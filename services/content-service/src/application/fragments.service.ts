import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { conflict, invalid, newId, notFound } from '@cms/service-kit';
import type { BlockNode } from '../domain/document.js';
import { DB, schema, type ContentDb } from '../infrastructure/db.js';
import { KINDS } from './kinds.js';
import { VersionsService } from './versions.service.js';

const { fragment, fragmentVersion, auditLog } = schema;
export type FragmentRow = typeof fragment.$inferSelect;
/** Onde o fragmento aparece. MVP: slot fixo do layout (header/footer) em todas as páginas ou só em algumas. */
export interface Placement { slot?: 'header' | 'footer' | 'none'; scope?: 'ALL' | 'PREFIX'; prefixes?: string[] }

/** Fragmentos: trechos reaproveitados (cabeçalho, rodapé, avisos), com o mesmo versionamento das páginas. */
@Injectable()
export class FragmentsService {
  constructor(@Inject(DB) private readonly db: ContentDb, private readonly versions: VersionsService) {}

  async list(siteId: string) {
    const rows = await this.db.select().from(fragment).where(and(eq(fragment.siteId, siteId), isNull(fragment.deletedAt))).orderBy(asc(fragment.code));
    return Promise.all(rows.map((f) => this.view(f)));
  }

  async get(id: string) {
    const [f] = await this.db.select().from(fragment).where(and(eq(fragment.id, id), isNull(fragment.deletedAt)));
    if (!f) throw notFound('Fragmento');
    return this.view(f);
  }

  private async view(f: FragmentRow) {
    const ids = [f.publishedVersionId, f.draftVersionId].filter(Boolean) as string[];
    const versions = ids.length ? await this.db.select().from(fragmentVersion).where(inArray(fragmentVersion.id, ids)) : [];
    return {
      fragment: f,
      published: versions.find((v) => v.id === f.publishedVersionId) ?? null,
      draft: versions.find((v) => v.id === f.draftVersionId) ?? null,
    };
  }

  async create(siteId: string, code: string, name: string, placement: Placement, actor?: string, initialTree: BlockNode[] = []) {
    if (!/^[a-z][a-z0-9-]*$/.test(code ?? '')) throw invalid('Código: letras minúsculas, números e hífen (ex.: header)');
    if (!name?.trim()) throw invalid('Informe o nome');
    const [dup] = await this.db.select({ id: fragment.id }).from(fragment).where(and(eq(fragment.siteId, siteId), eq(fragment.code, code), isNull(fragment.deletedAt)));
    if (dup) throw conflict(`Já existe o fragmento ${code}`);
    const id = newId();
    let draftVersionId = '';
    await this.db.transaction(async (tx) => {
      await tx.insert(fragment).values({ id, siteId, code, name: name.trim(), placement: this.cleanPlacement(placement), createdBy: actor, updatedBy: actor });
      draftVersionId = await this.versions.createFirstVersion(tx, KINDS.FRAGMENT, id, { tree: initialTree, locales: {}, translations: {} }, actor);
      await tx.insert(auditLog).values({ id: newId(), actor, siteId, service: 'content', entityType: 'FRAGMENT', entityId: id, action: 'CREATE', diff: { code } });
    });
    return { ...(await this.get(id)), draftVersionId };
  }

  async update(id: string, patch: { name?: string; placement?: Placement }, expectedRowVersion: number | undefined, actor?: string) {
    const { fragment: f } = await this.get(id);
    if (expectedRowVersion != null && expectedRowVersion !== f.rowVersion) throw conflict('Fragmento alterado por outra pessoa');
    await this.db.update(fragment).set({
      ...(patch.name ? { name: patch.name.trim() } : {}),
      ...(patch.placement ? { placement: this.cleanPlacement(patch.placement) } : {}),
      updatedAt: new Date(), updatedBy: actor, rowVersion: sql`${fragment.rowVersion} + 1`,
    }).where(eq(fragment.id, id));
    return this.get(id);
  }

  async remove(id: string, actor?: string) {
    const { fragment: f } = await this.get(id);
    await this.db.update(fragment).set({ deletedAt: new Date(), updatedBy: actor }).where(eq(fragment.id, f.id));
  }

  private cleanPlacement(p: Placement): Placement {
    const slot = p?.slot && ['header', 'footer', 'none'].includes(p.slot) ? p.slot : 'none';
    const scope = p?.scope === 'PREFIX' ? 'PREFIX' : 'ALL';
    const prefixes = scope === 'PREFIX' ? (p.prefixes ?? []).map((x) => '/' + String(x).trim().replace(/^\/+|\/+$/g, '')).filter((x) => x.length > 1) : [];
    return { slot, scope, prefixes };
  }
}
