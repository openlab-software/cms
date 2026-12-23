import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { DB, schema, type PluginDb } from '../infrastructure/db.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Manifest = Record<string, any>;

const sha256 = (s: string | Buffer) => createHash('sha256').update(s).digest('hex');
const MAX_FILE = 512 * 1024;

/** Formato do índice do registro remoto (GET <PLUGIN_REGISTRY_URL>/index.json). */
export interface RegistryIndex {
  schemaVersion: 1;
  plugins: { id: string; version: string; path: string; files: Record<string, string> }[];
}

/**
 * Pacotes disponíveis na loja: os que vêm no build (pasta plugins/) e os do registro remoto.
 * Do registro, cada arquivo é baixado, conferido pelo sha256 do índice e guardado no banco; o manifesto é validado
 * contra o JSON Schema do contrato. Plugins remotos não podem trazer componentes React (eles precisariam entrar
 * no build do site): seus blocos são renderizados pelo backend do plugin.
 */
@Injectable()
export class PluginRegistry {
  private readonly log = new Logger(PluginRegistry.name);
  private readonly dirs = new Map<string, string>(); // "id@versão" -> pasta do pacote do build
  readonly ajv = new Ajv2020({ allErrors: true, strict: false, useDefaults: true });
  private validateManifest?: ReturnType<Ajv2020['compile']>;

  constructor(@Inject(DB) private readonly db: PluginDb) {
    (addFormats as unknown as (a: Ajv2020) => void)(this.ajv);
  }

  pluginsDir() {
    return process.env.PLUGINS_DIR ?? resolve(dirname(fileURLToPath(import.meta.url)), '../../../../plugins');
  }

  registryUrl() {
    return (process.env.PLUGIN_REGISTRY_URL ?? '').replace(/\/$/, '');
  }

  private validator() {
    if (!this.validateManifest) {
      const req = createRequire(import.meta.url);
      this.validateManifest = this.ajv.compile(JSON.parse(readFileSync(req.resolve('@cms/plugin-sdk/plugin-manifest.schema.json'), 'utf8')));
    }
    return this.validateManifest;
  }

  private check(manifest: Manifest) {
    const v = this.validator();
    if (!v(manifest)) throw new Error(`manifesto inválido: ${this.ajv.errorsText(v.errors)}`);
  }

  private async upsertPackage(manifest: Manifest, source: 'BUNDLED' | 'REGISTRY', checksum: string) {
    const row = {
      id: manifest.id, version: manifest.version, pluginApiVersion: manifest.pluginApiVersion, coreCompat: manifest.coreCompat,
      name: manifest.name, summary: manifest.summary, category: manifest.category, publisher: manifest.publisher,
      iconUrl: manifest.icon ?? null, manifest, source, checksum,
    };
    const [old] = await this.db.select().from(schema.pluginPackage)
      .where(and(eq(schema.pluginPackage.id, manifest.id), eq(schema.pluginPackage.version, manifest.version)));
    if (old && old.source !== source) throw new Error(`${manifest.id}@${manifest.version} já existe como ${old.source}`);
    if (old && old.checksum !== checksum && source === 'REGISTRY') {
      throw new Error(`${manifest.id}@${manifest.version} mudou no registro sem mudar a versão (publique uma nova versão)`);
    }
    await this.db.insert(schema.pluginPackage).values(row)
      .onConflictDoUpdate({ target: [schema.pluginPackage.id, schema.pluginPackage.version], set: row });
    return old ? 'updated' : 'added';
  }

  /** Pacotes que vêm no build. */
  async scan() {
    const root = this.pluginsDir();
    if (!existsSync(root)) { this.log.warn(`Pasta de plugins não encontrada: ${root}`); return; }
    for (const name of readdirSync(root)) {
      const dir = join(root, name);
      const file = join(dir, 'plugin.json');
      if (!existsSync(file)) continue;
      const raw = readFileSync(file, 'utf8');
      const manifest = JSON.parse(raw) as Manifest;
      try {
        this.check(manifest);
        await this.upsertPackage(manifest, 'BUNDLED', sha256(raw));
        this.dirs.set(`${manifest.id}@${manifest.version}`, dir);
        this.log.log(`Plugin do build disponível: ${manifest.id}@${manifest.version}`);
      } catch (e) {
        this.log.error(`Plugin ${name}: ${(e as Error).message}`);
      }
    }
  }

  private async fetchText(url: string) {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000), redirect: 'error' });
    if (!res.ok) throw new Error(`HTTP ${res.status} em ${url}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_FILE) throw new Error(`arquivo grande demais: ${url}`);
    return buf;
  }

  /** Lê o índice do registro remoto, baixa e confere os pacotes novos. */
  async syncRemote() {
    const base = this.registryUrl();
    const result = { added: 0, updated: 0, errors: [] as string[], registryUrl: base };
    if (!base) { result.errors.push('PLUGIN_REGISTRY_URL não configurada'); return result; }
    let index: RegistryIndex;
    try {
      index = JSON.parse((await this.fetchText(`${base}/index.json`)).toString('utf8')) as RegistryIndex;
      if (index.schemaVersion !== 1 || !Array.isArray(index.plugins)) throw new Error('índice com formato desconhecido');
    } catch (e) {
      result.errors.push(`Registro indisponível: ${(e as Error).message}`);
      return result;
    }
    for (const entry of index.plugins) {
      const label = `${entry.id}@${entry.version}`;
      try {
        if (!entry.files?.['plugin.json']) throw new Error('índice sem plugin.json');
        const files = new Map<string, string>();
        for (const [rel, digest] of Object.entries(entry.files)) {
          const clean = posix.normalize(rel);
          if (clean.startsWith('..') || clean.startsWith('/')) throw new Error(`caminho inválido: ${rel}`);
          const buf = await this.fetchText(`${base}/${entry.path.replace(/^\/|\/$/g, '')}/${clean}`);
          if (sha256(buf) !== digest) throw new Error(`sha256 não confere em ${rel}`);
          files.set(clean, buf.toString('utf8'));
        }
        const manifest = JSON.parse(files.get('plugin.json')!) as Manifest;
        if (manifest.id !== entry.id || manifest.version !== entry.version) throw new Error('id/versão do manifesto diferem do índice');
        this.check(manifest);
        const withComponent = (manifest.contributes?.blockTypes ?? []).filter((b: Manifest) => (b.renderer ?? 'component') === 'component');
        if (withComponent.length) throw new Error(`blocos com componente React só em plugins do build: ${withComponent.map((b: Manifest) => b.code).join(', ')}`);
        for (const ref of this.referencedFiles(manifest)) if (!files.has(posix.normalize(ref))) throw new Error(`arquivo citado e ausente do índice: ${ref}`);
        const status = await this.upsertPackage(manifest, 'REGISTRY', sha256(files.get('plugin.json')!));
        await this.db.transaction(async (tx) => {
          await tx.delete(schema.pluginPackageFile).where(and(eq(schema.pluginPackageFile.pluginId, manifest.id), eq(schema.pluginPackageFile.version, manifest.version)));
          await tx.insert(schema.pluginPackageFile).values([...files].map(([path, content]) => ({
            pluginId: manifest.id, version: manifest.version, path, content, sha256: sha256(content),
          })));
        });
        if (status === 'added') result.added++; else result.updated++;
        this.log.log(`Plugin do registro disponível: ${label}`);
      } catch (e) {
        result.errors.push(`${label}: ${(e as Error).message}`);
      }
    }
    return result;
  }

  /** Arquivos citados no manifesto (precisam estar no pacote). */
  private referencedFiles(m: Manifest): string[] {
    const k = m.contributes ?? {};
    return [
      ...(k.connections ?? []).flatMap((c: Manifest) => (c.mappings ?? []).map((x: Manifest) => x.file)),
      ...(k.collections ?? []).map((c: Manifest) => c.itemSchema),
      ...(k.blockTypes ?? []).map((b: Manifest) => b.propsSchema),
      ...(k.pageTemplates ?? []).map((t: Manifest) => t.tree),
    ].filter(Boolean);
  }

  /** Lê um arquivo referenciado pelo manifesto (schemas, mapeamentos, árvores de template). */
  async readJson(pluginId: string, version: string, rel: string): Promise<Manifest> {
    const dir = this.dirs.get(`${pluginId}@${version}`);
    if (dir) {
      const p = resolve(dir, rel);
      if (!p.startsWith(resolve(dir))) throw new Error(`Caminho fora do pacote: ${rel}`);
      return JSON.parse(readFileSync(p, 'utf8')) as Manifest;
    }
    const [f] = await this.db.select().from(schema.pluginPackageFile).where(and(
      eq(schema.pluginPackageFile.pluginId, pluginId), eq(schema.pluginPackageFile.version, version), eq(schema.pluginPackageFile.path, posix.normalize(rel)),
    ));
    if (!f) throw new Error(`Arquivo ${rel} do pacote ${pluginId}@${version} não encontrado`);
    if (sha256(f.content) !== f.sha256) throw new Error(`Arquivo ${rel} adulterado (sha256)`);
    return JSON.parse(f.content) as Manifest;
  }
}
