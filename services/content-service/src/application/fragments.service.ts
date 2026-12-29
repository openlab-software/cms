import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { conflict, invalid, newId, notFound } from '@cms/service-kit';
import type { BlockNode } from '#domain/document.js';
import { DB, schema, type ContentDb } from '#infrastructure/db.js';
import { KINDS } from './kinds.js';
import { VersionsService } from './versions.service.js';

const { fragment, fragmentVersion, auditLog } = schema;
export type FragmentRow = typeof fragment.$inferSelect;
/**
 * Onde o fragmento aparece: slot fixo do layout (header/footer) em todas as páginas, só
 * em algumas (PREFIX) ou em todas menos algumas (EXCEPT). A escolha por página é feita
 * por `pickForSlot`, em @cms/layout-engine.
 */
export interface Placement {
  slot?: 'header' | 'footer' | 'none';
  scope?: 'ALL' | 'PREFIX' | 'EXCEPT';
  prefixes?: string[];
}

/**
 * Fragmentos: trechos reaproveitados (cabeçalho, rodapé, avisos), com o mesmo
 * versionamento das páginas.
 */
@Injectable()
export class FragmentsService {
  constructor(
    @Inject(DB) private readonly db: ContentDb,
    private readonly versions: VersionsService,
  ) {}

  async list(siteId: string) {
    const rows = await this.db
      .select()
      .from(fragment)
      .where(and(eq(fragment.siteId, siteId), isNull(fragment.deletedAt)))
      .orderBy(asc(fragment.code));
    return Promise.all(rows.map((row) => this.view(row)));
  }

  async get(id: string) {
    const [fragmentRow] = await this.db
      .select()
      .from(fragment)
      .where(and(eq(fragment.id, id), isNull(fragment.deletedAt)));
    if (!fragmentRow) throw notFound('Fragmento');
    return this.view(fragmentRow);
  }

  private async view(fragmentRow: FragmentRow) {
    const ids = [fragmentRow.publishedVersionId, fragmentRow.draftVersionId].filter(
      Boolean,
    ) as string[];
    const versions = ids.length
      ? await this.db
          .select()
          .from(fragmentVersion)
          .where(inArray(fragmentVersion.id, ids))
      : [];
    return {
      fragment: fragmentRow,
      published:
        versions.find((version) => version.id === fragmentRow.publishedVersionId) ?? null,
      draft:
        versions.find((version) => version.id === fragmentRow.draftVersionId) ?? null,
    };
  }

  async create(
    siteId: string,
    code: string,
    name: string,
    placement: Placement,
    actor?: string,
    initialTree: BlockNode[] = [],
  ) {
    if (!/^[a-z][a-z0-9-]*$/.test(code ?? ''))
      throw invalid('Código: letras minúsculas, números e hífen (ex.: header)');
    if (!name?.trim()) throw invalid('Informe o nome');
    const [duplicate] = await this.db
      .select({ id: fragment.id })
      .from(fragment)
      .where(
        and(
          eq(fragment.siteId, siteId),
          eq(fragment.code, code),
          isNull(fragment.deletedAt),
        ),
      );
    if (duplicate) throw conflict(`Já existe o fragmento ${code}`);
    const id = newId();
    let draftVersionId = '';
    await this.db.transaction(async (transaction) => {
      await transaction.insert(fragment).values({
        id,
        siteId,
        code,
        name: name.trim(),
        placement: this.cleanPlacement(placement),
        createdBy: actor,
        updatedBy: actor,
      });
      draftVersionId = await this.versions.createFirstVersion(
        transaction,
        KINDS.FRAGMENT,
        id,
        { tree: initialTree, locales: {}, translations: {} },
        actor,
      );
      await transaction.insert(auditLog).values({
        id: newId(),
        actor,
        siteId,
        service: 'content',
        entityType: 'FRAGMENT',
        entityId: id,
        action: 'CREATE',
        diff: { code },
      });
    });
    return { ...(await this.get(id)), draftVersionId };
  }

  async update(
    id: string,
    patch: { name?: string; placement?: Placement },
    expectedRowVersion: number | undefined,
    actor?: string,
  ) {
    const { fragment: fragmentRow } = await this.get(id);
    if (expectedRowVersion != null && expectedRowVersion !== fragmentRow.rowVersion)
      throw conflict('Fragmento alterado por outra pessoa');
    await this.db
      .update(fragment)
      .set({
        ...(patch.name ? { name: patch.name.trim() } : {}),
        ...(patch.placement ? { placement: this.cleanPlacement(patch.placement) } : {}),
        updatedAt: new Date(),
        updatedBy: actor,
        rowVersion: sql`${fragment.rowVersion} + 1`,
      })
      .where(eq(fragment.id, id));
    return this.get(id);
  }

  async remove(id: string, actor?: string) {
    const { fragment: fragmentRow } = await this.get(id);
    await this.db
      .update(fragment)
      .set({ deletedAt: new Date(), updatedBy: actor })
      .where(eq(fragment.id, fragmentRow.id));
  }

  private cleanPlacement(placement: Placement): Placement {
    const slot =
      placement?.slot && ['header', 'footer', 'none'].includes(placement.slot)
        ? placement.slot
        : 'none';
    const scope =
      placement?.scope === 'PREFIX' || placement?.scope === 'EXCEPT'
        ? placement.scope
        : 'ALL';
    const prefixes =
      scope === 'ALL'
        ? []
        : (placement.prefixes ?? [])
            .map((prefix) => String(prefix).trim())
            .filter(Boolean)
            // "/" é a página inicial
            .map((prefix) => '/' + prefix.replace(/^\/+|\/+$/g, ''));
    return { slot, scope, prefixes };
  }
}
