import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, asc, desc, eq, inArray, isNull, lte, max, sql } from 'drizzle-orm';
import jsonpatch, { type Operation } from 'fast-json-patch';
import { buildLayoutCss, DEFAULT_BREAKPOINTS, type Breakpoint } from '@cms/layout-engine';
import { conflict, invalid, newId, notFound, precondition } from '@cms/service-kit';
import { pickTranslatable, sha256, stableHash, type BlockNode, type PageDocument } from '../domain/document.js';
import { DB, schema, type ContentDb } from '../infrastructure/db.js';
import { cloneWithNewIds, createTree, loadTree, saveTree } from '../infrastructure/tree.repository.js';
import { BlockTypesService } from './block-types.service.js';
import { KINDS, type KindSpec } from './kinds.js';
import { SiteService } from './site.service.js';
import { WorkflowService } from './workflow.service.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Tx = Parameters<Parameters<ContentDb['transaction']>[0]>[0];
const { pageVersionLocale, versionSnapshot, auditLog, outboxEvent, approval, reviewComment, scheduledAction, page, pageLocale, fragment } = schema;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const OPEN = ['DRAFT', 'IN_REVIEW', 'APPROVED', 'SCHEDULED'];

export interface ValidationIssue {
  severity: 'ERROR' | 'WARNING'; code: string; blockId?: string; fieldPath?: string; locale?: string; message: string;
}

/**
 * Padrão único de versionamento para conteúdo com árvore de blocos (páginas e fragmentos).
 *
 *   DRAFT ──enviar──► IN_REVIEW ──aprovar──► APPROVED ──agendar──► SCHEDULED ──(agendador)──► PUBLISHED
 *     ▲                  │ pedir alterações      │                     │ cancelar                │
 *     └──────────────────┴───────────────────────┴─────────────────────┘                     SUPERSEDED
 *
 * Sem fluxo de aprovação configurado, qualquer versão aberta pode ser publicada ou agendada direto.
 * Só DRAFT é editável: editar algo em revisão exige pedir alterações (ou retirar) antes.
 */
@Injectable()
export class VersionsService {
  private readonly log = new Logger(VersionsService.name);
  constructor(
    @Inject(DB) private readonly db: ContentDb,
    private readonly sites: SiteService,
    private readonly blockTypes: BlockTypesService,
    private readonly workflows: WorkflowService,
  ) {}

  /* ------------------------------------------------------------------ leitura */

  async head(spec: KindSpec, headId: string): Promise<any> {
    const [h] = await this.db.select().from(spec.head).where(eq(spec.head.id, headId));
    if (!h) throw notFound(spec.label);
    return h;
  }

  async version(spec: KindSpec, versionId: string): Promise<{ row: any; doc: PageDocument }> {
    const [row] = await this.db.select().from(spec.version).where(eq(spec.version.id, versionId));
    if (!row) throw notFound('Versão');
    const { tree, translations } = await loadTree(this.db, row.blockTreeId);
    const locales: PageDocument['locales'] = {};
    if (spec.hasLocaleFields) {
      for (const l of await this.db.select().from(pageVersionLocale).where(eq(pageVersionLocale.pageVersionId, versionId))) {
        locales[l.locale] = {
          title: l.title, metaTitle: l.metaTitle, metaDescription: l.metaDescription,
          robotsIndex: l.robotsIndex, robotsFollow: l.robotsFollow, sitemapInclude: l.sitemapInclude,
        };
      }
    }
    return { row, doc: { tree, translations, locales } };
  }

  /** Descobre o tipo de uma versão pelo id (a fila de revisão e o agendador só têm o id). */
  async kindOfVersion(versionId: string): Promise<KindSpec> {
    for (const spec of Object.values(KINDS)) {
      const [r] = await this.db.select({ id: spec.version.id }).from(spec.version).where(eq(spec.version.id, versionId));
      if (r) return spec;
    }
    throw notFound('Versão');
  }

  listVersions(spec: KindSpec, headId: string) {
    return this.db.select().from(spec.version).where(eq(spec.version[spec.headFk], headId)).orderBy(desc(spec.version.versionNumber));
  }

  /* ------------------------------------------------------------------ escrita do documento */

  async saveDocument(tx: Tx | ContentDb, spec: KindSpec, versionId: string, treeId: string, doc: PageDocument) {
    await saveTree(tx as Tx, treeId, doc, await this.blockTypes.translatableByType());
    if (!spec.hasLocaleFields) return;
    await tx.delete(pageVersionLocale).where(eq(pageVersionLocale.pageVersionId, versionId));
    const rows = Object.entries(doc.locales ?? {}).filter(([, f]) => f && typeof f.title === 'string').map(([locale, f]) => ({
      pageVersionId: versionId, locale, title: f.title, metaTitle: f.metaTitle ?? null, metaDescription: f.metaDescription ?? null,
      robotsIndex: f.robotsIndex ?? true, robotsFollow: f.robotsFollow ?? true, sitemapInclude: f.sitemapInclude ?? true,
    }));
    if (rows.length) await tx.insert(pageVersionLocale).values(rows);
  }

  /** Primeira versão (rascunho v1) de um item recém-criado. */
  async createFirstVersion(tx: Tx, spec: KindSpec, headId: string, doc: PageDocument, actor?: string) {
    const versionId = newId();
    const treeId = await createTree(tx, spec.ownerKind);
    await tx.insert(spec.version).values({ id: versionId, [spec.headFk]: headId, versionNumber: 1, status: 'DRAFT', blockTreeId: treeId, createdBy: actor });
    await tx.update(spec.head).set({ draftVersionId: versionId }).where(eq(spec.head.id, headId));
    doc.tree = await this.normalizeTree(doc.tree ?? [], []);
    await this.saveDocument(tx, spec, versionId, treeId, doc);
    return versionId;
  }

  /** Cria a versão aberta a partir da publicada (ou de outra). Se já existe uma aberta, devolve ela. */
  async createDraft(spec: KindSpec, headId: string, basedOnVersionId?: string, actor?: string) {
    const h = await this.head(spec, headId);
    if (h.draftVersionId) return (await this.version(spec, h.draftVersionId)).row;
    const baseId = basedOnVersionId || h.publishedVersionId;
    if (!baseId) throw precondition('Item sem versão para copiar');
    const base = await this.version(spec, baseId);
    const cloned = cloneWithNewIds(base.doc);
    const versionId = newId();
    await this.db.transaction(async (tx) => {
      const [{ n }] = await tx.select({ n: max(spec.version.versionNumber) }).from(spec.version).where(eq(spec.version[spec.headFk], headId));
      const treeId = await createTree(tx, spec.ownerKind);
      await tx.insert(spec.version).values({
        id: versionId, [spec.headFk]: headId, versionNumber: (n ?? 0) + 1, status: 'DRAFT', basedOnVersionId: baseId, blockTreeId: treeId, createdBy: actor,
      });
      await tx.update(spec.head).set({ draftVersionId: versionId }).where(eq(spec.head.id, headId));
      await this.saveDocument(tx, spec, versionId, treeId, { ...base.doc, tree: cloned.tree, translations: cloned.translations });
    });
    return (await this.version(spec, versionId)).row;
  }

  /** Autosave do editor: JSON Patch sobre o documento, com concorrência otimista. Só rascunhos. */
  async patchDraft(spec: KindSpec, versionId: string, expectedRowVersion: number, ops: Operation[], actor?: string) {
    const { row, doc } = await this.version(spec, versionId);
    if (row.status !== 'DRAFT') throw precondition(`Versão em ${row.status}: peça alterações ou cancele o agendamento para voltar a editar`);
    if (row.rowVersion !== expectedRowVersion) throw conflict(`Versão alterada por outra pessoa (esperado ${expectedRowVersion}, atual ${row.rowVersion})`);
    let next: PageDocument;
    try {
      next = jsonpatch.applyPatch(structuredClone(doc), ops, true, false).newDocument;
    } catch (e) {
      throw invalid(`Operação inválida: ${(e as Error).message}`);
    }
    const issues: ValidationIssue[] = [];
    next.tree = await this.normalizeTree(next.tree ?? [], issues);
    next.translations ??= {};
    next.locales ??= {};
    await this.db.transaction(async (tx) => {
      const res = await tx.update(spec.version)
        .set({ rowVersion: sql`${spec.version.rowVersion} + 1`, updatedAt: new Date(), updatedBy: actor })
        .where(and(eq(spec.version.id, versionId), eq(spec.version.rowVersion, expectedRowVersion), eq(spec.version.status, 'DRAFT')))
        .returning({ id: spec.version.id });
      if (res.length === 0) throw conflict('Versão alterada por outra pessoa');
      await this.saveDocument(tx, spec, versionId, row.blockTreeId, next);
    });
    return { rowVersion: expectedRowVersion + 1, issues };
  }

  async discardDraft(spec: KindSpec, versionId: string) {
    const { row } = await this.version(spec, versionId);
    if (!OPEN.includes(row.status)) throw precondition('Só versões abertas podem ser descartadas');
    await this.db.transaction(async (tx) => {
      await tx.update(spec.version).set({ status: 'DISCARDED' }).where(eq(spec.version.id, versionId));
      await tx.update(spec.head).set({ draftVersionId: null }).where(eq(spec.head.id, row[spec.headFk]));
      await tx.update(scheduledAction).set({ status: 'CANCELLED' })
        .where(and(eq(scheduledAction.versionId, versionId), eq(scheduledAction.status, 'PENDING')));
    });
  }

  /* ------------------------------------------------------------------ fluxo editorial */

  private async siteOf(spec: KindSpec, row: any): Promise<string> {
    return (await this.head(spec, row[spec.headFk])).siteId;
  }

  private async transition(tx: Tx, spec: KindSpec, versionId: string, from: string[], set: Record<string, unknown>) {
    const res = await tx.update(spec.version)
      .set({ ...set, rowVersion: sql`${spec.version.rowVersion} + 1`, updatedAt: new Date() })
      .where(and(eq(spec.version.id, versionId), inArray(spec.version.status, from)))
      .returning({ id: spec.version.id });
    if (res.length === 0) throw conflict('A versão mudou de situação enquanto você agia; recarregue');
  }

  private async event(tx: Tx, spec: KindSpec, row: any, siteId: string, type: string, extra: Record<string, unknown> = {}) {
    await tx.insert(outboxEvent).values({
      id: newId(), aggregateType: spec.kind.toLowerCase(), aggregateId: row[spec.headFk], type: `${spec.eventPrefix}.${type}`,
      payload: { siteId, kind: spec.kind, itemId: row[spec.headFk], versionId: row.id, versionNumber: row.versionNumber, ...extra },
    });
  }

  private async audit(tx: Tx, spec: KindSpec, row: any, siteId: string, action: string, actor?: string, diff?: object) {
    await tx.insert(auditLog).values({ id: newId(), actor, siteId, service: 'content', entityType: spec.kind, entityId: row[spec.headFk], action, diff: { versionId: row.id, ...diff } });
  }

  async submit(spec: KindSpec, versionId: string, changeNote?: string, actor?: string) {
    const { row } = await this.version(spec, versionId);
    if (row.status !== 'DRAFT') throw precondition(`Só rascunhos podem ir para revisão (atual: ${row.status})`);
    const errors = (await this.validate(spec, versionId)).filter((i) => i.severity === 'ERROR');
    if (errors.length) throw precondition(`Corrija antes de enviar: ${errors.map((i) => i.message).join('; ')}`);
    const siteId = await this.siteOf(spec, row);
    await this.db.transaction(async (tx) => {
      await this.transition(tx, spec, versionId, ['DRAFT'], { status: 'IN_REVIEW', submittedAt: new Date(), submittedBy: actor, changeNote: changeNote || row.changeNote });
      await this.audit(tx, spec, row, siteId, 'SUBMIT', actor);
      await this.event(tx, spec, row, siteId, 'submitted', { by: actor });
    });
    return (await this.version(spec, versionId)).row;
  }

  /** APPROVED, CHANGES_REQUESTED (revisor) ou WITHDRAWN (autor retira da revisão e volta a editar). */
  async review(spec: KindSpec, versionId: string, decision: string, comment: string | undefined, actor?: string) {
    const { row } = await this.version(spec, versionId);
    const siteId = await this.siteOf(spec, row);
    const wf = await this.workflows.get(siteId, spec.kind);
    if (decision === 'WITHDRAWN') {
      if (!['IN_REVIEW', 'APPROVED'].includes(row.status)) throw precondition(`Nada a retirar (situação: ${row.status})`);
      await this.db.transaction(async (tx) => {
        await this.transition(tx, spec, versionId, ['IN_REVIEW', 'APPROVED'], { status: 'DRAFT' });
        await this.audit(tx, spec, row, siteId, 'WITHDRAW', actor);
      });
      return (await this.version(spec, versionId)).row;
    }
    if (!['APPROVED', 'CHANGES_REQUESTED'].includes(decision)) throw invalid('Decisão deve ser APPROVED, CHANGES_REQUESTED ou WITHDRAWN');
    if (row.status !== 'IN_REVIEW') throw precondition(`Só versões em revisão recebem parecer (atual: ${row.status})`);
    const who = (actor ?? '').trim();
    if (!who) throw invalid('Informe quem está revisando');
    if (!wf.allowSelfApproval && who.toLowerCase() === String(row.submittedBy ?? '').toLowerCase()) {
      throw precondition('Este fluxo não permite que quem enviou aprove a própria versão');
    }
    if (wf.approvers.length && !wf.approvers.some((a) => a.toLowerCase() === who.toLowerCase())) {
      throw precondition(`Somente ${wf.approvers.join(', ')} pode(m) revisar`);
    }
    if (decision === 'CHANGES_REQUESTED' && !comment?.trim()) throw invalid('Explique o que precisa mudar');
    await this.db.transaction(async (tx) => {
      await this.transition(tx, spec, versionId, ['IN_REVIEW'], { status: decision === 'APPROVED' ? 'APPROVED' : 'DRAFT' });
      await tx.insert(approval).values({ id: newId(), contentKind: spec.kind, versionId, stepOrder: 1, reviewer: who, decision: decision as 'APPROVED', comment: comment || null });
      await this.audit(tx, spec, row, siteId, decision, who, { comment });
      await this.event(tx, spec, row, siteId, decision === 'APPROVED' ? 'approved' : 'changes_requested', { by: who, comment });
    });
    return (await this.version(spec, versionId)).row;
  }

  private async assertPublishable(spec: KindSpec, row: any, siteId: string, emergency?: { reason?: string }) {
    const wf = await this.workflows.get(siteId, spec.kind);
    if (!wf.requireApproval) {
      if (!OPEN.includes(row.status)) throw precondition(`Versão em ${row.status} não pode ser publicada`);
      return;
    }
    if (['APPROVED', 'SCHEDULED'].includes(row.status)) return;
    if (emergency) {
      if (!emergency.reason?.trim()) throw invalid('Publicação emergencial exige justificativa');
      if (!OPEN.includes(row.status)) throw precondition(`Versão em ${row.status} não pode ser publicada`);
      return;
    }
    throw precondition('Este conteúdo exige aprovação: envie para revisão e aguarde a aprovação');
  }

  async schedule(spec: KindSpec, versionId: string, publishAt: Date, unpublishAt: Date | null, actor?: string) {
    const { row } = await this.version(spec, versionId);
    const siteId = await this.siteOf(spec, row);
    if (!(publishAt instanceof Date) || Number.isNaN(publishAt.getTime())) throw invalid('Data de publicação inválida');
    if (publishAt.getTime() < Date.now() + 30_000) throw invalid('Agende para pelo menos 1 minuto à frente (ou publique agora)');
    if (unpublishAt && unpublishAt <= publishAt) throw invalid('A retirada do ar deve ser depois da publicação');
    if (row.status === 'SCHEDULED') throw precondition('Já agendada: cancele o agendamento para mudar a data');
    await this.assertPublishable(spec, row, siteId);
    const errors = (await this.validate(spec, versionId)).filter((i) => i.severity === 'ERROR');
    if (errors.length) throw precondition(`Corrija antes de agendar: ${errors.map((i) => i.message).join('; ')}`);
    await this.db.transaction(async (tx) => {
      await this.transition(tx, spec, versionId, OPEN, { status: 'SCHEDULED', publishAt, unpublishAt });
      await tx.insert(scheduledAction).values({ id: newId(), contentKind: spec.kind, versionId, action: 'PUBLISH', runAt: publishAt, createdBy: actor });
      if (unpublishAt) await tx.insert(scheduledAction).values({ id: newId(), contentKind: spec.kind, versionId, action: 'UNPUBLISH', runAt: unpublishAt, createdBy: actor });
      await this.audit(tx, spec, row, siteId, 'SCHEDULE', actor, { publishAt, unpublishAt });
      await this.event(tx, spec, row, siteId, 'scheduled', { publishAt, unpublishAt });
    });
    return (await this.version(spec, versionId)).row;
  }

  async cancelSchedule(spec: KindSpec, versionId: string, actor?: string) {
    const { row } = await this.version(spec, versionId);
    if (row.status !== 'SCHEDULED') throw precondition('Versão não está agendada');
    const siteId = await this.siteOf(spec, row);
    const [approved] = await this.db.select({ id: approval.id }).from(approval)
      .where(and(eq(approval.versionId, versionId), eq(approval.decision, 'APPROVED'))).limit(1);
    await this.db.transaction(async (tx) => {
      await this.transition(tx, spec, versionId, ['SCHEDULED'], { status: approved ? 'APPROVED' : 'DRAFT', publishAt: null, unpublishAt: null });
      await tx.update(scheduledAction).set({ status: 'CANCELLED', updatedBy: actor })
        .where(and(eq(scheduledAction.versionId, versionId), eq(scheduledAction.status, 'PENDING')));
      await this.audit(tx, spec, row, siteId, 'CANCEL_SCHEDULE', actor);
    });
    return (await this.version(spec, versionId)).row;
  }

  /* ------------------------------------------------------------------ validação e publicação */

  async validate(spec: KindSpec, versionId: string): Promise<ValidationIssue[]> {
    const { row, doc } = await this.version(spec, versionId);
    const site = await this.sites.get(await this.siteOf(spec, row));
    const issues: ValidationIssue[] = [];
    if (spec.hasLocaleFields && !doc.locales[site.defaultLocale]?.title) {
      issues.push({ severity: 'ERROR', code: 'TITLE_REQUIRED', locale: site.defaultLocale, message: 'Título obrigatório no idioma padrão' });
    }
    await this.normalizeTree(doc.tree, issues);
    return issues;
  }

  /**
   * Publica: gera snapshot e CSS de layout por idioma (@cms/layout-engine), marca a anterior como SUPERSEDED,
   * atualiza os ponteiros do item e grava o evento na outbox — tudo numa transação.
   */
  async publish(spec: KindSpec, versionId: string, opts: {
    changeNote?: string; actor?: string; emergency?: boolean; emergencyReason?: string; bySchedule?: boolean;
  } = {}) {
    const issues = (await this.validate(spec, versionId)).filter((i) => i.severity === 'ERROR');
    if (issues.length) throw precondition(`Corrija antes de publicar: ${issues.map((i) => i.message).join('; ')}`);
    const { row, doc } = await this.version(spec, versionId);
    const h = await this.head(spec, row[spec.headFk]);
    if (opts.bySchedule) {
      if (row.status !== 'SCHEDULED') throw precondition('Agendamento cancelado');
    } else {
      await this.assertPublishable(spec, row, h.siteId, opts.emergency ? { reason: opts.emergencyReason } : undefined);
    }
    const site = await this.sites.get(h.siteId);
    const locales = (await this.sites.locales(site.id)).filter((l) => l.isEnabled);
    const bpRows = await this.sites.breakpoints(site.id);
    const bps: Breakpoint[] = bpRows.length ? bpRows.map((b) => ({ code: b.code, minWidthPx: b.minWidthPx, gridColumns: b.gridColumns, containerMaxPx: b.containerMaxPx })) : DEFAULT_BREAKPOINTS;
    const translatable = await this.blockTypes.translatableByType();
    const layoutCss = buildLayoutCss(doc.tree, bps, spec.kind === 'FRAGMENT' ? { root: `[data-fragment="${h.code}"]` } : undefined);
    const layoutCssHash = `sha256-${sha256(layoutCss)}`;

    const published: string[] = [];
    const skipped: string[] = [];
    const snapshots: (typeof versionSnapshot.$inferInsert)[] = [];
    const statusByLocale: Record<string, 'COMPLETE' | 'PARTIAL' | 'MISSING'> = {};
    for (const l of locales) {
      const isDefault = l.locale === site.defaultLocale;
      const { tree, missing } = this.localizedTree(doc, l.locale, isDefault, translatable);
      const status = isDefault ? 'COMPLETE' : missing > 0 ? (doc.translations?.[l.locale] ? 'PARTIAL' : 'MISSING') : 'COMPLETE';
      statusByLocale[l.locale] = status;
      if (!isDefault && status !== 'COMPLETE' && l.missingTranslationPolicy === 'HIDE') { skipped.push(l.locale); continue; }
      let snapshot: Record<string, unknown>;
      if (spec.hasLocaleFields) {
        const fields = doc.locales[l.locale] ?? doc.locales[site.defaultLocale];
        snapshot = {
          title: fields?.title ?? '',
          seo: {
            title: fields?.metaTitle || fields?.title || '', description: fields?.metaDescription ?? '',
            robots: `${fields?.robotsIndex === false ? 'noindex' : 'index'},${fields?.robotsFollow === false ? 'nofollow' : 'follow'}`,
            sitemapInclude: fields?.sitemapInclude !== false,
          },
          pageType: h.pageType,
          tree,
        };
      } else {
        snapshot = { code: h.code, name: h.name, tree };
      }
      snapshots.push({ contentKind: spec.kind, versionId, locale: l.locale, snapshot, snapshotHash: stableHash(snapshot), layoutCss, layoutCssHash });
      published.push(l.locale);
    }

    // título e caminho seguem no evento para que consumidores (plugins, busca) não precisem consultar o content
    let path = '';
    if (spec.kind === 'PAGE') {
      const [pl] = await this.db.select().from(pageLocale).where(and(eq(pageLocale.pageId, h.id), eq(pageLocale.locale, site.defaultLocale), isNull(pageLocale.deletedAt)));
      if (pl && !pl.isPattern) path = pl.fullPath;
    }
    const title = spec.hasLocaleFields ? doc.locales[site.defaultLocale]?.title ?? '' : h.name;

    const now = new Date();
    await this.db.transaction(async (tx) => {
      if (h.publishedVersionId && h.publishedVersionId !== versionId) {
        await tx.update(spec.version).set({ status: 'SUPERSEDED', supersededAt: now }).where(eq(spec.version.id, h.publishedVersionId));
        // retirada agendada da versão anterior deixa de fazer sentido
        await tx.update(scheduledAction).set({ status: 'CANCELLED' })
          .where(and(eq(scheduledAction.versionId, h.publishedVersionId), eq(scheduledAction.status, 'PENDING')));
      }
      await this.transition(tx, spec, versionId, OPEN, {
        status: 'PUBLISHED', publishedAt: now, publishedBy: opts.actor ?? (opts.bySchedule ? 'agendador' : null),
        changeNote: opts.changeNote || row.changeNote || null, contentHash: stableHash(doc),
      });
      await tx.update(spec.head).set({
        publishedVersionId: versionId, draftVersionId: null, lastPublishedAt: now, firstPublishedAt: h.firstPublishedAt ?? now,
        updatedAt: now, updatedBy: opts.actor,
      }).where(eq(spec.head.id, h.id));
      if (spec.hasLocaleFields) {
        for (const [loc, st] of Object.entries(statusByLocale)) {
          await tx.update(pageVersionLocale).set({ translationStatus: st })
            .where(and(eq(pageVersionLocale.pageVersionId, versionId), eq(pageVersionLocale.locale, loc)));
        }
      }
      await tx.delete(versionSnapshot).where(and(eq(versionSnapshot.contentKind, spec.kind), eq(versionSnapshot.versionId, versionId)));
      if (snapshots.length) await tx.insert(versionSnapshot).values(snapshots);
      await this.audit(tx, spec, row, h.siteId, opts.emergency ? 'PUBLISH_EMERGENCY' : 'PUBLISH', opts.actor, { published, skipped, reason: opts.emergencyReason });
      await this.event(tx, spec, row, h.siteId, 'published', { title, path, locales: published, cacheTags: [`${spec.kind.toLowerCase()}:${h.id}`], by: opts.actor, bySchedule: !!opts.bySchedule });
    });
    const [after] = await this.db.select().from(spec.version).where(eq(spec.version.id, versionId));
    return { version: after, published, skipped };
  }

  async unpublish(spec: KindSpec, headId: string, actor?: string) {
    const h = await this.head(spec, headId);
    if (!h.publishedVersionId) throw precondition('Não está publicado');
    const { row } = await this.version(spec, h.publishedVersionId);
    await this.db.transaction(async (tx) => {
      await tx.update(spec.version).set({ status: 'UNPUBLISHED' }).where(eq(spec.version.id, h.publishedVersionId));
      await tx.update(spec.head).set({ publishedVersionId: null, updatedBy: actor, updatedAt: new Date() }).where(eq(spec.head.id, headId));
      await this.audit(tx, spec, row, h.siteId, 'UNPUBLISH', actor);
      await this.event(tx, spec, row, h.siteId, 'unpublished', { cacheTags: [`${spec.kind.toLowerCase()}:${headId}`] });
    });
  }

  /* ------------------------------------------------------------------ agendador */

  /** Executa as ações vencidas. Várias réplicas podem rodar: SKIP LOCKED garante uma execução por ação. */
  async runDueSchedules(limit = 20) {
    let done = 0;
    for (let i = 0; i < limit; i++) {
      const job = await this.db.transaction(async (tx) => {
        const [a] = await tx.select().from(scheduledAction)
          .where(and(eq(scheduledAction.status, 'PENDING'), lte(scheduledAction.runAt, new Date())))
          .orderBy(asc(scheduledAction.runAt)).limit(1).for('update', { skipLocked: true });
        if (!a) return null;
        // marca antes de executar: uma ação nunca roda duas vezes
        await tx.update(scheduledAction).set({ status: 'DONE', updatedAt: new Date() }).where(eq(scheduledAction.id, a.id));
        return a;
      });
      if (!job) break;
      try {
        const spec = KINDS[job.contentKind as 'PAGE'];
        if (!spec) throw new Error(`Tipo ${job.contentKind} sem suporte`);
        if (job.action === 'PUBLISH') await this.publish(spec, job.versionId, { bySchedule: true, actor: job.createdBy ?? 'agendador' });
        else {
          const { row } = await this.version(spec, job.versionId);
          const h = await this.head(spec, row[spec.headFk]);
          if (h.publishedVersionId === job.versionId) await this.unpublish(spec, h.id, 'agendador');
        }
        done++;
        this.log.log(`Agendamento executado: ${job.action} ${job.contentKind} ${job.versionId}`);
      } catch (e) {
        const msg = (e as { message?: string; error?: { message?: string } }).error?.message ?? (e as Error).message;
        this.log.error(`Agendamento falhou (${job.id}): ${msg}`);
        await this.db.update(scheduledAction).set({ status: 'FAILED', lastError: msg }).where(eq(scheduledAction.id, job.id));
      }
    }
    return done;
  }

  /* ------------------------------------------------------------------ revisão: fila e comentários */

  async reviewQueue(siteId: string) {
    const pages = await this.db.select({ v: schema.pageVersion, title: pageVersionLocale.title, path: pageLocale.fullPath })
      .from(schema.pageVersion)
      .innerJoin(page, eq(page.id, schema.pageVersion.pageId))
      .leftJoin(pageVersionLocale, eq(pageVersionLocale.pageVersionId, schema.pageVersion.id))
      .leftJoin(pageLocale, and(eq(pageLocale.pageId, page.id), isNull(pageLocale.deletedAt)))
      .where(and(eq(page.siteId, siteId), eq(schema.pageVersion.status, 'IN_REVIEW'), isNull(page.deletedAt)));
    const frags = await this.db.select({ v: schema.fragmentVersion, title: fragment.name, path: fragment.code })
      .from(schema.fragmentVersion)
      .innerJoin(fragment, eq(fragment.id, schema.fragmentVersion.fragmentId))
      .where(and(eq(fragment.siteId, siteId), eq(schema.fragmentVersion.status, 'IN_REVIEW'), isNull(fragment.deletedAt)));
    const seen = new Set<string>();
    const out: { kind: 'PAGE' | 'FRAGMENT'; row: any; title: string; path: string }[] = [];
    for (const p of pages) if (!seen.has(p.v.id)) { seen.add(p.v.id); out.push({ kind: 'PAGE', row: p.v, title: p.title ?? '', path: p.path ?? '' }); }
    for (const f of frags) out.push({ kind: 'FRAGMENT', row: f.v, title: f.title, path: `fragmento:${f.path}` });
    return out.sort((a, b) => +(a.row.submittedAt ?? 0) - +(b.row.submittedAt ?? 0));
  }

  async reviewEntries(spec: KindSpec, versionId: string) {
    const { row } = await this.version(spec, versionId);
    const [comments, approvals] = await Promise.all([
      this.db.select().from(reviewComment).where(and(eq(reviewComment.contentKind, spec.kind), eq(reviewComment.versionId, versionId))),
      this.db.select().from(approval).where(and(eq(approval.contentKind, spec.kind), eq(approval.versionId, versionId))),
    ]);
    const entries = [
      ...comments.map((c) => ({ id: c.id, kind: 'COMMENT', author: c.author, body: c.body, blockId: c.blockId ?? '', createdAt: c.createdAt })),
      ...approvals.map((a) => ({ id: a.id, kind: a.decision, author: a.reviewer, body: a.comment ?? '', blockId: '', createdAt: a.decidedAt })),
    ];
    if (row.submittedAt) entries.push({ id: `${row.id}:sub`, kind: 'SUBMITTED', author: row.submittedBy ?? '', body: row.changeNote ?? '', blockId: '', createdAt: row.submittedAt });
    if (row.status === 'SCHEDULED' && row.publishAt) entries.push({ id: `${row.id}:sch`, kind: 'SCHEDULED', author: '', body: row.publishAt.toISOString(), blockId: '', createdAt: row.updatedAt });
    if (row.publishedAt) entries.push({ id: `${row.id}:pub`, kind: 'PUBLISHED', author: row.publishedBy ?? '', body: '', blockId: '', createdAt: row.publishedAt });
    return entries.sort((a, b) => +a.createdAt - +b.createdAt);
  }

  async addComment(spec: KindSpec, versionId: string, body: string, blockId: string | undefined, actor?: string) {
    await this.version(spec, versionId);
    if (!body?.trim()) throw invalid('Comentário vazio');
    if (blockId && !UUID_RE.test(blockId)) throw invalid('block_id inválido');
    const id = newId();
    const row = { id, contentKind: spec.kind, versionId, blockId: blockId || null, author: actor || 'admin', body: body.trim().slice(0, 4000) };
    await this.db.insert(reviewComment).values(row);
    return { ...row, kind: 'COMMENT', blockId: row.blockId ?? '', createdAt: new Date() };
  }

  /* ------------------------------------------------------------------ internos */

  /** Garante IDs, tipos conhecidos, props como objeto e regras de contêiner. */
  async normalizeTree(tree: BlockNode[], issues: ValidationIssue[]): Promise<BlockNode[]> {
    const types = new Map((await this.blockTypes.all()).map((t) => [t.code, t]));
    const seen = new Set<string>();
    const fix = (nodes: BlockNode[]): BlockNode[] => nodes.map((n) => {
      if (!n || typeof n !== 'object') throw invalid('Bloco inválido na árvore');
      const t = types.get(n.type);
      if (!t) throw invalid(`Tipo de bloco desconhecido: ${n.type}`);
      let id = typeof n.id === 'string' && UUID_RE.test(n.id) ? n.id : newId();
      if (seen.has(id)) id = newId();
      seen.add(id);
      if (!t.isEnabled) issues.push({ severity: 'WARNING', code: 'BLOCK_DISABLED', blockId: id, message: `O bloco ${t.name} foi desativado` });
      if (n.dataSourceId && !UUID_RE.test(n.dataSourceId)) throw invalid(`dataSourceId inválido no bloco ${id}`);
      if (t.supportsDataSource && !n.dataSourceId) issues.push({ severity: 'WARNING', code: 'DATA_SOURCE_MISSING', blockId: id, message: `${t.name} sem fonte de dados` });
      if (n.children?.length && !t.isContainer) throw invalid(`${t.name} não aceita blocos dentro`);
      return {
        id, type: n.type, name: n.name ?? null, props: n.props && typeof n.props === 'object' ? n.props : {},
        dataSourceId: n.dataSourceId ?? null, locked: !!n.locked, hidden: !!n.hidden, slot: n.slot ?? 'children',
        layout: n.layout, children: t.isContainer ? fix(n.children ?? []) : undefined,
      };
    });
    return fix(tree);
  }

  /** Árvore do idioma: props do idioma padrão + campos traduzidos (fallback no padrão). */
  private localizedTree(doc: PageDocument, locale: string, isDefault: boolean, translatable: Map<string, Set<string>>) {
    let missing = 0;
    const tr = doc.translations?.[locale] ?? {};
    const map = (nodes: BlockNode[]): unknown[] => nodes.filter((n) => !n.hidden).map((n) => {
      const fields = translatable.get(n.type) ?? new Set<string>();
      let props = n.props;
      if (!isDefault && fields.size) {
        const own = pickTranslatable(n.props, fields);
        const t = tr[n.id] ?? {};
        for (const k of Object.keys(own)) if (t[k] == null || t[k] === '') missing++;
        props = { ...n.props, ...pickTranslatable(t, fields) };
      }
      return { id: n.id, type: n.type, props, dataSourceId: n.dataSourceId ?? null, slot: n.slot ?? 'children', children: n.children ? map(n.children) : [] };
    });
    return { tree: map(doc.tree), missing };
  }
}
