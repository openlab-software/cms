import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { withFieldOrder } from '@cms/service-kit';
import { DB, schema, type PluginDb } from '#infrastructure/db.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Manifest = Record<string, any>;

const sha256 = (content: string | Buffer) =>
  createHash('sha256').update(content).digest('hex');
const MAX_FILE = 512 * 1024;

/** O manifesto é guardado em jsonb: a ordem dos campos dos formulários vai anotada. */
const withOrderedForms = (manifest: Manifest): Manifest => ({
  ...manifest,
  ...(manifest.settings?.schema && {
    settings: { ...manifest.settings, schema: withFieldOrder(manifest.settings.schema) },
  }),
  ...(manifest.contributes?.actions && {
    contributes: {
      ...manifest.contributes,
      actions: manifest.contributes.actions.map((action: Manifest) =>
        action.inputSchema
          ? { ...action, inputSchema: withFieldOrder(action.inputSchema) }
          : action,
      ),
    },
  }),
});

/** Formato do índice do registro remoto (GET <PLUGIN_REGISTRY_URL>/index.json). */
export interface RegistryIndex {
  schemaVersion: 1;
  plugins: { id: string; version: string; path: string; files: Record<string, string> }[];
}

/**
 * Pacotes disponíveis na loja: os que vêm no build (pasta plugins/) e os do registro
 * remoto.
 * Do registro, cada arquivo é baixado, conferido pelo sha256 do índice e guardado no
 * banco; o manifesto é validado contra o JSON Schema do contrato. Plugins remotos não
 * podem trazer
 * componentes React (eles
 * precisariam entrar no build do site): seus blocos são renderizados pelo backend do
 * plugin.
 */
@Injectable()
export class PluginRegistry {
  private readonly log = new Logger(PluginRegistry.name);
  // "id@versão" -> pasta do pacote do build
  private readonly dirs = new Map<string, string>();
  readonly ajv = new Ajv2020({ allErrors: true, strict: false, useDefaults: true });
  private validateManifest?: ReturnType<Ajv2020['compile']>;

  constructor(@Inject(DB) private readonly db: PluginDb) {
    (addFormats as unknown as (validator: Ajv2020) => void)(this.ajv);
  }

  pluginsDirectory() {
    return (
      process.env.PLUGINS_DIR ??
      resolve(dirname(fileURLToPath(import.meta.url)), '../../../../plugins')
    );
  }

  registryUrl() {
    return (process.env.PLUGIN_REGISTRY_URL ?? '').replace(/\/$/, '');
  }

  private validator() {
    if (!this.validateManifest) {
      const requireModule = createRequire(import.meta.url);
      this.validateManifest = this.ajv.compile(
        JSON.parse(
          readFileSync(
            requireModule.resolve('@cms/plugin-sdk/plugin-manifest.schema.json'),
            'utf8',
          ),
        ),
      );
    }
    return this.validateManifest;
  }

  private check(manifest: Manifest) {
    const validate = this.validator();
    if (!validate(manifest))
      throw new Error(`manifesto inválido: ${this.ajv.errorsText(validate.errors)}`);
  }

  private async upsertPackage(
    manifest: Manifest,
    source: 'BUNDLED' | 'REGISTRY',
    checksum: string,
  ) {
    const row = {
      id: manifest.id,
      version: manifest.version,
      pluginApiVersion: manifest.pluginApiVersion,
      coreCompat: manifest.coreCompat,
      name: manifest.name,
      summary: manifest.summary,
      category: manifest.category,
      publisher: manifest.publisher,
      iconUrl: manifest.icon ?? null,
      manifest: withOrderedForms(manifest),
      source,
      checksum,
    };
    const [old] = await this.db
      .select()
      .from(schema.pluginPackage)
      .where(
        and(
          eq(schema.pluginPackage.id, manifest.id),
          eq(schema.pluginPackage.version, manifest.version),
        ),
      );
    if (old && old.source !== source)
      throw new Error(`${manifest.id}@${manifest.version} já existe como ${old.source}`);
    if (old && old.checksum !== checksum && source === 'REGISTRY') {
      throw new Error(
        `${manifest.id}@${manifest.version} mudou no registro sem mudar a versão ` +
          '(publique ' +
          'uma nova versão)',
      );
    }
    await this.db
      .insert(schema.pluginPackage)
      .values(row)
      .onConflictDoUpdate({
        target: [schema.pluginPackage.id, schema.pluginPackage.version],
        set: row,
      });
    return old ? 'updated' : 'added';
  }

  /** Pacotes que vêm no build. */
  async scan() {
    const root = this.pluginsDirectory();
    if (!existsSync(root)) {
      this.log.warn(`Pasta de plugins não encontrada: ${root}`);
      return;
    }
    for (const name of readdirSync(root)) {
      const directory = join(root, name);
      const file = join(directory, 'plugin.json');
      if (!existsSync(file)) continue;
      const raw = readFileSync(file, 'utf8');
      const manifest = JSON.parse(raw) as Manifest;
      try {
        this.check(manifest);
        await this.upsertPackage(manifest, 'BUNDLED', sha256(raw));
        this.dirs.set(`${manifest.id}@${manifest.version}`, directory);
        this.log.log(`Plugin do build disponível: ${manifest.id}@${manifest.version}`);
      } catch (error) {
        this.log.error(`Plugin ${name}: ${(error as Error).message}`);
      }
    }
  }

  private async fetchText(url: string) {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(10_000),
      redirect: 'error',
    });
    if (!response.ok) throw new Error(`HTTP ${response.status} em ${url}`);
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length > MAX_FILE) throw new Error(`arquivo grande demais: ${url}`);
    return buffer;
  }

  /** Lê o índice do registro remoto, baixa e confere os pacotes novos. */
  async syncRemote() {
    const base = this.registryUrl();
    const result = { added: 0, updated: 0, errors: [] as string[], registryUrl: base };
    if (!base) {
      result.errors.push('PLUGIN_REGISTRY_URL não configurada');
      return result;
    }
    let index: RegistryIndex;
    try {
      index = JSON.parse(
        (await this.fetchText(`${base}/index.json`)).toString('utf8'),
      ) as RegistryIndex;
      if (index.schemaVersion !== 1 || !Array.isArray(index.plugins))
        throw new Error('índice com formato desconhecido');
    } catch (error) {
      result.errors.push(`Registro indisponível: ${(error as Error).message}`);
      return result;
    }
    for (const entry of index.plugins) {
      const label = `${entry.id}@${entry.version}`;
      try {
        if (!entry.files?.['plugin.json']) throw new Error('índice sem plugin.json');
        const files = new Map<string, string>();
        for (const [relativePath, digest] of Object.entries(entry.files)) {
          const clean = posix.normalize(relativePath);
          if (clean.startsWith('..') || clean.startsWith('/'))
            throw new Error(`caminho inválido: ${relativePath}`);
          const buffer = await this.fetchText(
            `${base}/${entry.path.replace(/^\/|\/$/g, '')}/${clean}`,
          );
          if (sha256(buffer) !== digest)
            throw new Error(`sha256 não confere em ${relativePath}`);
          files.set(clean, buffer.toString('utf8'));
        }
        const manifest = JSON.parse(files.get('plugin.json')!) as Manifest;
        if (manifest.id !== entry.id || manifest.version !== entry.version)
          throw new Error('id/versão do manifesto diferem do índice');
        this.check(manifest);
        const withComponent = (manifest.contributes?.blockTypes ?? []).filter(
          (blockType: Manifest) => (blockType.renderer ?? 'component') === 'component',
        );
        if (withComponent.length)
          throw new Error(
            'blocos com componente React só em plugins do build: ' +
              withComponent.map((blockType: Manifest) => blockType.code).join(', '),
          );
        for (const ref of this.referencedFiles(manifest))
          if (!files.has(posix.normalize(ref)))
            throw new Error(`arquivo citado e ausente do índice: ${ref}`);
        const status = await this.upsertPackage(
          manifest,
          'REGISTRY',
          sha256(files.get('plugin.json')!),
        );
        await this.db.transaction(async (transaction) => {
          await transaction
            .delete(schema.pluginPackageFile)
            .where(
              and(
                eq(schema.pluginPackageFile.pluginId, manifest.id),
                eq(schema.pluginPackageFile.version, manifest.version),
              ),
            );
          await transaction.insert(schema.pluginPackageFile).values(
            [...files].map(([path, content]) => ({
              pluginId: manifest.id,
              version: manifest.version,
              path,
              content,
              sha256: sha256(content),
            })),
          );
        });
        if (status === 'added') result.added++;
        else result.updated++;
        this.log.log(`Plugin do registro disponível: ${label}`);
      } catch (error) {
        result.errors.push(`${label}: ${(error as Error).message}`);
      }
    }
    return result;
  }

  /** Arquivos citados no manifesto (precisam estar no pacote). */
  private referencedFiles(manifest: Manifest): string[] {
    const contributes = manifest.contributes ?? {};
    return [
      ...(contributes.connections ?? []).flatMap((connection: Manifest) =>
        (connection.mappings ?? []).map((mapping: Manifest) => mapping.file),
      ),
      ...(contributes.collections ?? []).map(
        (collection: Manifest) => collection.itemSchema,
      ),
      ...(contributes.blockTypes ?? []).map(
        (blockType: Manifest) => blockType.propsSchema,
      ),
      ...(contributes.pageTemplates ?? []).map(
        (pageTemplate: Manifest) => pageTemplate.tree,
      ),
    ].filter(Boolean);
  }

  /**
   * Lê um arquivo referenciado pelo manifesto (schemas, mapeamentos, árvores de
   * template).
   */
  async readJson(
    pluginId: string,
    version: string,
    relativePath: string,
  ): Promise<Manifest> {
    const directory = this.dirs.get(`${pluginId}@${version}`);
    if (directory) {
      const filePath = resolve(directory, relativePath);
      if (!filePath.startsWith(resolve(directory)))
        throw new Error(`Caminho fora do pacote: ${relativePath}`);
      return JSON.parse(readFileSync(filePath, 'utf8')) as Manifest;
    }
    const [packageFile] = await this.db
      .select()
      .from(schema.pluginPackageFile)
      .where(
        and(
          eq(schema.pluginPackageFile.pluginId, pluginId),
          eq(schema.pluginPackageFile.version, version),
          eq(schema.pluginPackageFile.path, posix.normalize(relativePath)),
        ),
      );
    if (!packageFile)
      throw new Error(
        `Arquivo ${relativePath} do pacote ${pluginId}@${version} não encontrado`,
      );
    if (sha256(packageFile.content) !== packageFile.sha256)
      throw new Error(`Arquivo ${relativePath} adulterado (sha256)`);
    return JSON.parse(packageFile.content) as Manifest;
  }
}
