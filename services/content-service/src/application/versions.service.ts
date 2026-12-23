import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, asc, desc, eq, inArray, isNull, lte, max, sql } from 'drizzle-orm';
import jsonpatch, { type Operation } from 'fast-json-patch';
import {
  buildLayoutCss,
  buildThemeCss,
  DEFAULT_BREAKPOINTS,
  resolveTheme,
  themeContrastWarnings,
  THEME_TOKENS,
  themeTokenError,
  type Breakpoint,
  type ThemeTokens,
} from '@cms/layout-engine';
import { conflict, invalid, newId, notFound, precondition } from '@cms/service-kit';
import {
  pickTranslatable,
  sha256,
  stableHash,
  type BlockNode,
  type PageDocument,
} from '#domain/document.js';
import { DB, schema, type ContentDb } from '#infrastructure/db.js';
import {
  cloneWithNewIds,
  createTree,
  loadTree,
  saveTree,
} from '#infrastructure/tree.repository.js';
import { BlockTypesService } from './block-types.service.js';
import { KINDS, type KindSpec } from './kinds.js';
import { SiteService } from './site.service.js';
import { WorkflowService } from './workflow.service.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Transaction = Parameters<Parameters<ContentDb['transaction']>[0]>[0];
const {
  pageVersionLocale,
  versionSnapshot,
  auditLog,
  outboxEvent,
  approval,
  reviewComment,
  scheduledAction,
  page,
  pageLocale,
  fragment,
  themeToken,
} = schema;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const OPEN = ['DRAFT', 'IN_REVIEW', 'APPROVED', 'SCHEDULED'];

export interface ValidationIssue {
  severity: 'ERROR' | 'WARNING';
  code: string;
  blockId?: string;
  fieldPath?: string;
  locale?: string;
  message: string;
}

/**
 * Padrão único de versionamento (páginas, fragmentos e temas).
 *
 *   DRAFT ──enviar──► IN_REVIEW ──aprovar──► APPROVED ──agendar──► SCHEDULED
 *   ──(agendador)──►
 *   PUBLISHED
 *     ▲ │ pedir alterações │ │ cancelar │
 *     └──────────────────┴───────────────────────┴─────────────────────┘ SUPERSEDED
 *
 * Sem fluxo de aprovação configurado, qualquer versão aberta pode ser publicada ou
 * agendada direto.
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
    const [head] = await this.db.select().from(spec.head).where(eq(spec.head.id, headId));
    if (!head) throw notFound(spec.label);
    return head;
  }

  async version(
    spec: KindSpec,
    versionId: string,
  ): Promise<{ row: any; doc: PageDocument }> {
    const [row] = await this.db
      .select()
      .from(spec.version)
      .where(eq(spec.version.id, versionId));
    if (!row) throw notFound('Versão');
    if (!spec.ownerKind) {
      const rows = await this.db
        .select()
        .from(themeToken)
        .where(
          and(eq(themeToken.themeVersionId, versionId), eq(themeToken.mode, 'LIGHT')),
        );
      return {
        row,
        doc: {
          tree: [],
          translations: {},
          locales: {},
          tokens: resolveTheme(
            Object.fromEntries(rows.map((token) => [token.tokenKey, token.value])),
          ),
        },
      };
    }
    const { tree, translations } = await loadTree(this.db, row.blockTreeId);
    const locales: PageDocument['locales'] = {};
    if (spec.hasLocaleFields) {
      for (const localeRow of await this.db
        .select()
        .from(pageVersionLocale)
        .where(eq(pageVersionLocale.pageVersionId, versionId))) {
        locales[localeRow.locale] = {
          title: localeRow.title,
          metaTitle: localeRow.metaTitle,
          metaDescription: localeRow.metaDescription,
          robotsIndex: localeRow.robotsIndex,
          robotsFollow: localeRow.robotsFollow,
          sitemapInclude: localeRow.sitemapInclude,
        };
      }
    }
    return { row, doc: { tree, translations, locales } };
  }

  /**
   * Descobre o tipo de uma versão pelo id (a fila de revisão e o agendador só têm o id).
   */
  async kindOfVersion(versionId: string): Promise<KindSpec> {
    for (const spec of Object.values(KINDS)) {
      const [versionRow] = await this.db
        .select({ id: spec.version.id })
        .from(spec.version)
        .where(eq(spec.version.id, versionId));
      if (versionRow) return spec;
    }
    throw notFound('Versão');
  }

  listVersions(spec: KindSpec, headId: string) {
    return this.db
      .select()
      .from(spec.version)
      .where(eq(spec.version[spec.headFk], headId))
      .orderBy(desc(spec.version.versionNumber));
  }

  /*
   * ------------------------------------------------------------------ escrita do
   * documento
   */

  async saveDocument(
    transaction: Transaction | ContentDb,
    spec: KindSpec,
    versionId: string,
    treeId: string | null,
    doc: PageDocument,
  ) {
    if (!treeId) {
      const tokens = resolveTheme(doc.tokens);
      await transaction
        .delete(themeToken)
        .where(eq(themeToken.themeVersionId, versionId));
      await transaction.insert(themeToken).values(
        THEME_TOKENS.map((definition) => ({
          themeVersionId: versionId,
          tokenKey: definition.key,
          tokenGroup: definition.group,
          value: tokens[definition.key],
        })),
      );
      return;
    }
    await saveTree(
      transaction as Transaction,
      treeId,
      doc,
      await this.blockTypes.translatableByType(),
    );
    if (!spec.hasLocaleFields) return;
    await transaction
      .delete(pageVersionLocale)
      .where(eq(pageVersionLocale.pageVersionId, versionId));
    const rows = Object.entries(doc.locales ?? {})
      .filter(
        ([, localeFields]) => localeFields && typeof localeFields.title === 'string',
      )
      .map(([locale, localeFields]) => ({
        pageVersionId: versionId,
        locale,
        title: localeFields.title,
        metaTitle: localeFields.metaTitle ?? null,
        metaDescription: localeFields.metaDescription ?? null,
        robotsIndex: localeFields.robotsIndex ?? true,
        robotsFollow: localeFields.robotsFollow ?? true,
        sitemapInclude: localeFields.sitemapInclude ?? true,
      }));
    if (rows.length) await transaction.insert(pageVersionLocale).values(rows);
  }

  /** Primeira versão (rascunho v1) de um item recém-criado. */
  async createFirstVersion(
    transaction: Transaction,
    spec: KindSpec,
    headId: string,
    doc: PageDocument,
    actor?: string,
  ) {
    const versionId = newId();
    const treeId = spec.ownerKind && (await createTree(transaction, spec.ownerKind));
    await transaction.insert(spec.version).values({
      id: versionId,
      [spec.headFk]: headId,
      versionNumber: 1,
      status: 'DRAFT',
      ...(treeId ? { blockTreeId: treeId } : {}),
      createdBy: actor,
    });
    await transaction
      .update(spec.head)
      .set({ draftVersionId: versionId })
      .where(eq(spec.head.id, headId));
    doc.tree = await this.normalizeTree(doc.tree ?? [], []);
    await this.saveDocument(transaction, spec, versionId, treeId, doc);
    return versionId;
  }

  /**
   * Cria a versão aberta a partir da publicada (ou de outra). Se já existe uma aberta,
   * devolve ela.
   */
  async createDraft(
    spec: KindSpec,
    headId: string,
    basedOnVersionId?: string,
    actor?: string,
  ) {
    const head = await this.head(spec, headId);
    if (head.draftVersionId) return (await this.version(spec, head.draftVersionId)).row;
    const baseId = basedOnVersionId || head.publishedVersionId;
    if (!baseId) throw precondition('Item sem versão para copiar');
    const base = await this.version(spec, baseId);
    const cloned = cloneWithNewIds(base.doc);
    const versionId = newId();
    await this.db.transaction(async (transaction) => {
      const [{ highestNumber }] = await transaction
        .select({ highestNumber: max(spec.version.versionNumber) })
        .from(spec.version)
        .where(eq(spec.version[spec.headFk], headId));
      const treeId = spec.ownerKind && (await createTree(transaction, spec.ownerKind));
      await transaction.insert(spec.version).values({
        id: versionId,
        [spec.headFk]: headId,
        versionNumber: (highestNumber ?? 0) + 1,
        status: 'DRAFT',
        basedOnVersionId: baseId,
        ...(treeId ? { blockTreeId: treeId } : {}),
        createdBy: actor,
      });
      await transaction
        .update(spec.head)
        .set({ draftVersionId: versionId })
        .where(eq(spec.head.id, headId));
      await this.saveDocument(transaction, spec, versionId, treeId, {
        ...base.doc,
        tree: cloned.tree,
        translations: cloned.translations,
      });
    });
    return (await this.version(spec, versionId)).row;
  }

  /**
   * Autosave do editor: JSON Patch sobre o documento, com concorrência otimista. Só
   * rascunhos.
   */
  async patchDraft(
    spec: KindSpec,
    versionId: string,
    expectedRowVersion: number,
    operations: Operation[],
    actor?: string,
  ) {
    const { row, doc } = await this.version(spec, versionId);
    if (row.status !== 'DRAFT')
      throw precondition(
        `Versão em ${row.status}: peça alterações ou cancele o agendamento para ` +
          'voltar a editar',
      );
    if (row.rowVersion !== expectedRowVersion)
      throw conflict(
        `Versão alterada por outra pessoa (esperado ${expectedRowVersion}, atual ` +
          `${row.rowVersion})`,
      );
    let next: PageDocument;
    try {
      next = jsonpatch.applyPatch(
        structuredClone(doc),
        operations,
        true,
        false,
      ).newDocument;
    } catch (error) {
      throw invalid(`Operação inválida: ${(error as Error).message}`);
    }
    const issues: ValidationIssue[] = [];
    next.tree = await this.normalizeTree(next.tree ?? [], issues);
    next.translations ??= {};
    next.locales ??= {};
    if (!spec.ownerKind) next.tokens = this.checkTokens(next.tokens, issues);
    await this.db.transaction(async (transaction) => {
      const result = await transaction
        .update(spec.version)
        .set({
          rowVersion: sql`${spec.version.rowVersion} + 1`,
          updatedAt: new Date(),
          updatedBy: actor,
        })
        .where(
          and(
            eq(spec.version.id, versionId),
            eq(spec.version.rowVersion, expectedRowVersion),
            eq(spec.version.status, 'DRAFT'),
          ),
        )
        .returning({ id: spec.version.id });
      if (result.length === 0) throw conflict('Versão alterada por outra pessoa');
      await this.saveDocument(
        transaction,
        spec,
        versionId,
        row.blockTreeId ?? null,
        next,
      );
    });
    return { rowVersion: expectedRowVersion + 1, issues };
  }

  async discardDraft(spec: KindSpec, versionId: string) {
    const { row } = await this.version(spec, versionId);
    if (!OPEN.includes(row.status))
      throw precondition('Só versões abertas podem ser descartadas');
    await this.db.transaction(async (transaction) => {
      await transaction
        .update(spec.version)
        .set({ status: 'DISCARDED' })
        .where(eq(spec.version.id, versionId));
      await transaction
        .update(spec.head)
        .set({ draftVersionId: null })
        .where(eq(spec.head.id, row[spec.headFk]));
      await transaction
        .update(scheduledAction)
        .set({ status: 'CANCELLED' })
        .where(
          and(
            eq(scheduledAction.versionId, versionId),
            eq(scheduledAction.status, 'PENDING'),
          ),
        );
    });
  }

  /* ------------------------------------------------------------------ fluxo editorial */

  private async siteOf(spec: KindSpec, row: any): Promise<string> {
    return (await this.head(spec, row[spec.headFk])).siteId;
  }

  private async transition(
    transaction: Transaction,
    spec: KindSpec,
    versionId: string,
    from: string[],
    set: Record<string, unknown>,
  ) {
    const result = await transaction
      .update(spec.version)
      .set({
        ...set,
        rowVersion: sql`${spec.version.rowVersion} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(spec.version.id, versionId), inArray(spec.version.status, from)))
      .returning({ id: spec.version.id });
    if (result.length === 0)
      throw conflict('A versão mudou de situação enquanto você agia; recarregue');
  }

  private async event(
    transaction: Transaction,
    spec: KindSpec,
    row: any,
    siteId: string,
    type: string,
    extra: Record<string, unknown> = {},
  ) {
    await transaction.insert(outboxEvent).values({
      id: newId(),
      aggregateType: spec.kind.toLowerCase(),
      aggregateId: row[spec.headFk],
      type: `${spec.eventPrefix}.${type}`,
      payload: {
        siteId,
        kind: spec.kind,
        itemId: row[spec.headFk],
        versionId: row.id,
        versionNumber: row.versionNumber,
        ...extra,
      },
    });
  }

  private async audit(
    transaction: Transaction,
    spec: KindSpec,
    row: any,
    siteId: string,
    action: string,
    actor?: string,
    diff?: object,
  ) {
    await transaction.insert(auditLog).values({
      id: newId(),
      actor,
      siteId,
      service: 'content',
      entityType: spec.kind,
      entityId: row[spec.headFk],
      action,
      diff: { versionId: row.id, ...diff },
    });
  }

  async submit(spec: KindSpec, versionId: string, changeNote?: string, actor?: string) {
    const { row } = await this.version(spec, versionId);
    if (row.status !== 'DRAFT')
      throw precondition(`Só rascunhos podem ir para revisão (atual: ${row.status})`);
    const errors = (await this.validate(spec, versionId)).filter(
      (issue) => issue.severity === 'ERROR',
    );
    if (errors.length)
      throw precondition(
        `Corrija antes de enviar: ${errors.map((issue) => issue.message).join('; ')}`,
      );
    const siteId = await this.siteOf(spec, row);
    await this.db.transaction(async (transaction) => {
      await this.transition(transaction, spec, versionId, ['DRAFT'], {
        status: 'IN_REVIEW',
        submittedAt: new Date(),
        submittedBy: actor,
        changeNote: changeNote || row.changeNote,
      });
      await this.audit(transaction, spec, row, siteId, 'SUBMIT', actor);
      await this.event(transaction, spec, row, siteId, 'submitted', { by: actor });
    });
    return (await this.version(spec, versionId)).row;
  }

  /**
   * APPROVED, CHANGES_REQUESTED (revisor) ou WITHDRAWN (autor retira da revisão e volta a
   * editar).
   */
  async review(
    spec: KindSpec,
    versionId: string,
    decision: string,
    comment: string | undefined,
    actor?: string,
  ) {
    const { row } = await this.version(spec, versionId);
    const siteId = await this.siteOf(spec, row);
    const workflow = await this.workflows.get(siteId, spec.kind);
    if (decision === 'WITHDRAWN') {
      if (!['IN_REVIEW', 'APPROVED'].includes(row.status))
        throw precondition(`Nada a retirar (situação: ${row.status})`);
      await this.db.transaction(async (transaction) => {
        await this.transition(transaction, spec, versionId, ['IN_REVIEW', 'APPROVED'], {
          status: 'DRAFT',
        });
        await this.audit(transaction, spec, row, siteId, 'WITHDRAW', actor);
      });
      return (await this.version(spec, versionId)).row;
    }
    if (!['APPROVED', 'CHANGES_REQUESTED'].includes(decision))
      throw invalid('Decisão deve ser APPROVED, CHANGES_REQUESTED ou WITHDRAWN');
    if (row.status !== 'IN_REVIEW')
      throw precondition(`Só versões em revisão recebem parecer (atual: ${row.status})`);
    const who = (actor ?? '').trim();
    if (!who) throw invalid('Informe quem está revisando');
    if (
      !workflow.allowSelfApproval &&
      who.toLowerCase() === String(row.submittedBy ?? '').toLowerCase()
    ) {
      throw precondition(
        'Este fluxo não permite que quem enviou aprove a própria versão',
      );
    }
    if (
      workflow.approvers.length &&
      !workflow.approvers.some((approver) => approver.toLowerCase() === who.toLowerCase())
    ) {
      throw precondition(`Somente ${workflow.approvers.join(', ')} pode(m) revisar`);
    }
    if (decision === 'CHANGES_REQUESTED' && !comment?.trim())
      throw invalid('Explique o que precisa mudar');
    await this.db.transaction(async (transaction) => {
      await this.transition(transaction, spec, versionId, ['IN_REVIEW'], {
        status: decision === 'APPROVED' ? 'APPROVED' : 'DRAFT',
      });
      await transaction.insert(approval).values({
        id: newId(),
        contentKind: spec.kind,
        versionId,
        stepOrder: 1,
        reviewer: who,
        decision: decision as 'APPROVED',
        comment: comment || null,
      });
      await this.audit(transaction, spec, row, siteId, decision, who, { comment });
      await this.event(
        transaction,
        spec,
        row,
        siteId,
        decision === 'APPROVED' ? 'approved' : 'changes_requested',
        { by: who, comment },
      );
    });
    return (await this.version(spec, versionId)).row;
  }

  private async assertPublishable(
    spec: KindSpec,
    row: any,
    siteId: string,
    emergency?: { reason?: string },
  ) {
    const workflow = await this.workflows.get(siteId, spec.kind);
    if (!workflow.requireApproval) {
      if (!OPEN.includes(row.status))
        throw precondition(`Versão em ${row.status} não pode ser publicada`);
      return;
    }
    if (['APPROVED', 'SCHEDULED'].includes(row.status)) return;
    if (emergency) {
      if (!emergency.reason?.trim())
        throw invalid('Publicação emergencial exige justificativa');
      if (!OPEN.includes(row.status))
        throw precondition(`Versão em ${row.status} não pode ser publicada`);
      return;
    }
    throw precondition(
      'Este conteúdo exige aprovação: envie para revisão e aguarde a aprovação',
    );
  }

  async schedule(
    spec: KindSpec,
    versionId: string,
    publishAt: Date,
    unpublishAt: Date | null,
    actor?: string,
  ) {
    const { row } = await this.version(spec, versionId);
    const siteId = await this.siteOf(spec, row);
    if (!(publishAt instanceof Date) || Number.isNaN(publishAt.getTime()))
      throw invalid('Data de publicação inválida');
    if (publishAt.getTime() < Date.now() + 30_000)
      throw invalid('Agende para pelo menos 1 minuto à frente (ou publique agora)');
    if (unpublishAt && unpublishAt <= publishAt)
      throw invalid('A retirada do ar deve ser depois da publicação');
    if (row.status === 'SCHEDULED')
      throw precondition('Já agendada: cancele o agendamento para mudar a data');
    await this.assertPublishable(spec, row, siteId);
    const errors = (await this.validate(spec, versionId)).filter(
      (issue) => issue.severity === 'ERROR',
    );
    if (errors.length)
      throw precondition(
        `Corrija antes de agendar: ${errors.map((issue) => issue.message).join('; ')}`,
      );
    await this.db.transaction(async (transaction) => {
      await this.transition(transaction, spec, versionId, OPEN, {
        status: 'SCHEDULED',
        publishAt,
        unpublishAt,
      });
      await transaction.insert(scheduledAction).values({
        id: newId(),
        contentKind: spec.kind,
        versionId,
        action: 'PUBLISH',
        runAt: publishAt,
        createdBy: actor,
      });
      if (unpublishAt)
        await transaction.insert(scheduledAction).values({
          id: newId(),
          contentKind: spec.kind,
          versionId,
          action: 'UNPUBLISH',
          runAt: unpublishAt,
          createdBy: actor,
        });
      await this.audit(transaction, spec, row, siteId, 'SCHEDULE', actor, {
        publishAt,
        unpublishAt,
      });
      await this.event(transaction, spec, row, siteId, 'scheduled', {
        publishAt,
        unpublishAt,
      });
    });
    return (await this.version(spec, versionId)).row;
  }

  async cancelSchedule(spec: KindSpec, versionId: string, actor?: string) {
    const { row } = await this.version(spec, versionId);
    if (row.status !== 'SCHEDULED') throw precondition('Versão não está agendada');
    const siteId = await this.siteOf(spec, row);
    const [approved] = await this.db
      .select({ id: approval.id })
      .from(approval)
      .where(and(eq(approval.versionId, versionId), eq(approval.decision, 'APPROVED')))
      .limit(1);
    await this.db.transaction(async (transaction) => {
      await this.transition(transaction, spec, versionId, ['SCHEDULED'], {
        status: approved ? 'APPROVED' : 'DRAFT',
        publishAt: null,
        unpublishAt: null,
      });
      await transaction
        .update(scheduledAction)
        .set({ status: 'CANCELLED', updatedBy: actor })
        .where(
          and(
            eq(scheduledAction.versionId, versionId),
            eq(scheduledAction.status, 'PENDING'),
          ),
        );
      await this.audit(transaction, spec, row, siteId, 'CANCEL_SCHEDULE', actor);
    });
    return (await this.version(spec, versionId)).row;
  }

  /*
   * ------------------------------------------------------------------ validação e
   * publicação
   */

  async validate(spec: KindSpec, versionId: string): Promise<ValidationIssue[]> {
    const { row, doc } = await this.version(spec, versionId);
    const site = await this.sites.get(await this.siteOf(spec, row));
    const issues: ValidationIssue[] = [];
    if (spec.hasLocaleFields && !doc.locales[site.defaultLocale]?.title) {
      issues.push({
        severity: 'ERROR',
        code: 'TITLE_REQUIRED',
        locale: site.defaultLocale,
        message: 'Título obrigatório no idioma padrão',
      });
    }
    await this.normalizeTree(doc.tree, issues);
    if (!spec.ownerKind) this.checkTokens(doc.tokens, issues);
    return issues;
  }

  /**
   * Publica: gera snapshot e CSS por idioma (@cms/layout-engine; tema tem um só, no
   * idioma padrão), marca a anterior como SUPERSEDED, atualiza os ponteiros do item e
   * grava o evento na
   * outbox — tudo numa transação.
   */
  async publish(
    spec: KindSpec,
    versionId: string,
    options: {
      changeNote?: string;
      actor?: string;
      emergency?: boolean;
      emergencyReason?: string;
      bySchedule?: boolean;
    } = {},
  ) {
    const issues = (await this.validate(spec, versionId)).filter(
      (issue) => issue.severity === 'ERROR',
    );
    if (issues.length)
      throw precondition(
        `Corrija antes de publicar: ${issues.map((issue) => issue.message).join('; ')}`,
      );
    const { row, doc } = await this.version(spec, versionId);
    const head = await this.head(spec, row[spec.headFk]);
    if (options.bySchedule) {
      if (row.status !== 'SCHEDULED') throw precondition('Agendamento cancelado');
    } else {
      await this.assertPublishable(
        spec,
        row,
        head.siteId,
        options.emergency ? { reason: options.emergencyReason } : undefined,
      );
    }
    const site = await this.sites.get(head.siteId);
    const locales = (await this.sites.locales(site.id)).filter(
      (siteLocale) => siteLocale.isEnabled,
    );
    const breakpointRows = await this.sites.breakpoints(site.id);
    const breakpoints: Breakpoint[] = breakpointRows.length
      ? breakpointRows.map((breakpoint) => ({
          code: breakpoint.code,
          minWidthPx: breakpoint.minWidthPx,
          gridColumns: breakpoint.gridColumns,
          containerMaxPx: breakpoint.containerMaxPx,
        }))
      : DEFAULT_BREAKPOINTS;
    const translatable = await this.blockTypes.translatableByType();
    const layoutCss = !spec.ownerKind
      ? buildThemeCss(doc.tokens)
      : buildLayoutCss(
          doc.tree,
          breakpoints,
          spec.kind === 'FRAGMENT'
            ? { root: `[data-fragment="${head.code}"]` }
            : undefined,
        );
    const layoutCssHash = `sha256-${sha256(layoutCss)}`;

    const published: string[] = [];
    const skipped: string[] = [];
    const snapshots: (typeof versionSnapshot.$inferInsert)[] = [];
    const statusByLocale: Record<string, 'COMPLETE' | 'PARTIAL' | 'MISSING'> = {};
    for (const siteLocale of spec.ownerKind
      ? locales
      : [{ locale: site.defaultLocale, missingTranslationPolicy: 'FALLBACK_DEFAULT' }]) {
      const isDefault = siteLocale.locale === site.defaultLocale;
      const { tree, missing } = this.localizedTree(
        doc,
        siteLocale.locale,
        isDefault,
        translatable,
      );
      const status = isDefault
        ? 'COMPLETE'
        : missing > 0
          ? doc.translations?.[siteLocale.locale]
            ? 'PARTIAL'
            : 'MISSING'
          : 'COMPLETE';
      statusByLocale[siteLocale.locale] = status;
      if (
        !isDefault &&
        status !== 'COMPLETE' &&
        siteLocale.missingTranslationPolicy === 'HIDE'
      ) {
        skipped.push(siteLocale.locale);
        continue;
      }
      let snapshot: Record<string, unknown>;
      if (spec.hasLocaleFields) {
        const fields = doc.locales[siteLocale.locale] ?? doc.locales[site.defaultLocale];
        snapshot = {
          title: fields?.title ?? '',
          seo: {
            title: fields?.metaTitle || fields?.title || '',
            description: fields?.metaDescription ?? '',
            robots:
              `${fields?.robotsIndex === false ? 'noindex' : 'index'},` +
              (fields?.robotsFollow === false ? 'nofollow' : 'follow'),
            sitemapInclude: fields?.sitemapInclude !== false,
          },
          pageType: head.pageType,
          tree,
        };
      } else if (!spec.ownerKind) {
        snapshot = { name: head.name, tokens: doc.tokens };
      } else {
        snapshot = { code: head.code, name: head.name, tree };
      }
      snapshots.push({
        contentKind: spec.kind,
        versionId,
        locale: siteLocale.locale,
        snapshot,
        snapshotHash: stableHash(snapshot),
        layoutCss,
        layoutCssHash,
      });
      published.push(siteLocale.locale);
    }

    // título e caminho seguem no evento para que consumidores (plugins, busca) não
    // precisem consultar o content
    let path = '';
    if (spec.kind === 'PAGE') {
      const [defaultPageLocale] = await this.db
        .select()
        .from(pageLocale)
        .where(
          and(
            eq(pageLocale.pageId, head.id),
            eq(pageLocale.locale, site.defaultLocale),
            isNull(pageLocale.deletedAt),
          ),
        );
      if (defaultPageLocale && !defaultPageLocale.isPattern)
        path = defaultPageLocale.fullPath;
    }
    const title = spec.hasLocaleFields
      ? (doc.locales[site.defaultLocale]?.title ?? '')
      : head.name;

    const now = new Date();
    await this.db.transaction(async (transaction) => {
      if (head.publishedVersionId && head.publishedVersionId !== versionId) {
        await transaction
          .update(spec.version)
          .set({ status: 'SUPERSEDED', supersededAt: now })
          .where(eq(spec.version.id, head.publishedVersionId));
        // retirada agendada da versão anterior deixa de fazer sentido
        await transaction
          .update(scheduledAction)
          .set({ status: 'CANCELLED' })
          .where(
            and(
              eq(scheduledAction.versionId, head.publishedVersionId),
              eq(scheduledAction.status, 'PENDING'),
            ),
          );
      }
      await this.transition(transaction, spec, versionId, OPEN, {
        status: 'PUBLISHED',
        publishedAt: now,
        publishedBy: options.actor ?? (options.bySchedule ? 'agendador' : null),
        changeNote: options.changeNote || row.changeNote || null,
        contentHash: stableHash(doc),
      });
      await transaction
        .update(spec.head)
        .set({
          publishedVersionId: versionId,
          draftVersionId: null,
          lastPublishedAt: now,
          firstPublishedAt: head.firstPublishedAt ?? now,
          updatedAt: now,
          updatedBy: options.actor,
        })
        .where(eq(spec.head.id, head.id));
      if (spec.hasLocaleFields) {
        for (const [locale, translationStatus] of Object.entries(statusByLocale)) {
          await transaction
            .update(pageVersionLocale)
            .set({ translationStatus })
            .where(
              and(
                eq(pageVersionLocale.pageVersionId, versionId),
                eq(pageVersionLocale.locale, locale),
              ),
            );
        }
      }
      await transaction
        .delete(versionSnapshot)
        .where(
          and(
            eq(versionSnapshot.contentKind, spec.kind),
            eq(versionSnapshot.versionId, versionId),
          ),
        );
      if (snapshots.length) await transaction.insert(versionSnapshot).values(snapshots);
      await this.audit(
        transaction,
        spec,
        row,
        head.siteId,
        options.emergency ? 'PUBLISH_EMERGENCY' : 'PUBLISH',
        options.actor,
        { published, skipped, reason: options.emergencyReason },
      );
      await this.event(transaction, spec, row, head.siteId, 'published', {
        title,
        path,
        locales: published,
        cacheTags: [`${spec.kind.toLowerCase()}:${head.id}`],
        by: options.actor,
        bySchedule: !!options.bySchedule,
      });
    });
    const [after] = await this.db
      .select()
      .from(spec.version)
      .where(eq(spec.version.id, versionId));
    return { version: after, published, skipped };
  }

  async unpublish(spec: KindSpec, headId: string, actor?: string) {
    const head = await this.head(spec, headId);
    if (!head.publishedVersionId) throw precondition('Não está publicado');
    if (spec.kind === 'THEME' && head.isDefault)
      throw precondition(
        'Este tema está em uso no site: use outro antes de tirá-lo do ar',
      );
    const { row } = await this.version(spec, head.publishedVersionId);
    await this.db.transaction(async (transaction) => {
      await transaction
        .update(spec.version)
        .set({ status: 'UNPUBLISHED' })
        .where(eq(spec.version.id, head.publishedVersionId));
      await transaction
        .update(spec.head)
        .set({ publishedVersionId: null, updatedBy: actor, updatedAt: new Date() })
        .where(eq(spec.head.id, headId));
      await this.audit(transaction, spec, row, head.siteId, 'UNPUBLISH', actor);
      await this.event(transaction, spec, row, head.siteId, 'unpublished', {
        cacheTags: [`${spec.kind.toLowerCase()}:${headId}`],
      });
    });
  }

  /* ------------------------------------------------------------------ agendador */

  /**
   * Executa as ações vencidas. Várias réplicas podem rodar: SKIP LOCKED garante uma
   * execução por ação.
   */
  async runDueSchedules(limit = 20) {
    let done = 0;
    for (let i = 0; i < limit; i++) {
      const job = await this.db.transaction(async (transaction) => {
        const [action] = await transaction
          .select()
          .from(scheduledAction)
          .where(
            and(
              eq(scheduledAction.status, 'PENDING'),
              lte(scheduledAction.runAt, new Date()),
            ),
          )
          .orderBy(asc(scheduledAction.runAt))
          .limit(1)
          .for('update', { skipLocked: true });
        if (!action) return null;
        // marca antes de executar: uma ação nunca roda duas vezes
        await transaction
          .update(scheduledAction)
          .set({ status: 'DONE', updatedAt: new Date() })
          .where(eq(scheduledAction.id, action.id));
        return action;
      });
      if (!job) break;
      try {
        const spec = KINDS[job.contentKind as 'PAGE'];
        if (!spec) throw new Error(`Tipo ${job.contentKind} sem suporte`);
        if (job.action === 'PUBLISH')
          await this.publish(spec, job.versionId, {
            bySchedule: true,
            actor: job.createdBy ?? 'agendador',
          });
        else {
          const { row } = await this.version(spec, job.versionId);
          const head = await this.head(spec, row[spec.headFk]);
          if (head.publishedVersionId === job.versionId)
            await this.unpublish(spec, head.id, 'agendador');
        }
        done++;
        this.log.log(
          `Agendamento executado: ${job.action} ${job.contentKind} ${job.versionId}`,
        );
      } catch (error) {
        const message =
          (error as { message?: string; error?: { message?: string } }).error?.message ??
          (error as Error).message;
        this.log.error(`Agendamento falhou (${job.id}): ${message}`);
        await this.db
          .update(scheduledAction)
          .set({ status: 'FAILED', lastError: message })
          .where(eq(scheduledAction.id, job.id));
      }
    }
    return done;
  }

  /*
   * ------------------------------------------------------------------ revisão: fila e
   * comentários
   */

  async reviewQueue(siteId: string) {
    const pages = await this.db
      .select({
        version: schema.pageVersion,
        title: pageVersionLocale.title,
        path: pageLocale.fullPath,
      })
      .from(schema.pageVersion)
      .innerJoin(page, eq(page.id, schema.pageVersion.pageId))
      .leftJoin(
        pageVersionLocale,
        eq(pageVersionLocale.pageVersionId, schema.pageVersion.id),
      )
      .leftJoin(
        pageLocale,
        and(eq(pageLocale.pageId, page.id), isNull(pageLocale.deletedAt)),
      )
      .where(
        and(
          eq(page.siteId, siteId),
          eq(schema.pageVersion.status, 'IN_REVIEW'),
          isNull(page.deletedAt),
        ),
      );
    const fragments = await this.db
      .select({
        version: schema.fragmentVersion,
        title: fragment.name,
        path: fragment.code,
      })
      .from(schema.fragmentVersion)
      .innerJoin(fragment, eq(fragment.id, schema.fragmentVersion.fragmentId))
      .where(
        and(
          eq(fragment.siteId, siteId),
          eq(schema.fragmentVersion.status, 'IN_REVIEW'),
          isNull(fragment.deletedAt),
        ),
      );
    const seen = new Set<string>();
    const out: { kind: 'PAGE' | 'FRAGMENT'; row: any; title: string; path: string }[] =
      [];
    for (const pageVersionRow of pages)
      if (!seen.has(pageVersionRow.version.id)) {
        seen.add(pageVersionRow.version.id);
        out.push({
          kind: 'PAGE',
          row: pageVersionRow.version,
          title: pageVersionRow.title ?? '',
          path: pageVersionRow.path ?? '',
        });
      }
    for (const fragmentVersionRow of fragments)
      out.push({
        kind: 'FRAGMENT',
        row: fragmentVersionRow.version,
        title: fragmentVersionRow.title,
        path: `fragmento:${fragmentVersionRow.path}`,
      });
    return out.sort(
      (left, right) => +(left.row.submittedAt ?? 0) - +(right.row.submittedAt ?? 0),
    );
  }

  async reviewEntries(spec: KindSpec, versionId: string) {
    const { row } = await this.version(spec, versionId);
    const [comments, approvals] = await Promise.all([
      this.db
        .select()
        .from(reviewComment)
        .where(
          and(
            eq(reviewComment.contentKind, spec.kind),
            eq(reviewComment.versionId, versionId),
          ),
        ),
      this.db
        .select()
        .from(approval)
        .where(
          and(eq(approval.contentKind, spec.kind), eq(approval.versionId, versionId)),
        ),
    ]);
    const entries = [
      ...comments.map((comment) => ({
        id: comment.id,
        kind: 'COMMENT',
        author: comment.author,
        body: comment.body,
        blockId: comment.blockId ?? '',
        createdAt: comment.createdAt,
      })),
      ...approvals.map((approvalRow) => ({
        id: approvalRow.id,
        kind: approvalRow.decision,
        author: approvalRow.reviewer,
        body: approvalRow.comment ?? '',
        blockId: '',
        createdAt: approvalRow.decidedAt,
      })),
    ];
    if (row.submittedAt)
      entries.push({
        id: `${row.id}:sub`,
        kind: 'SUBMITTED',
        author: row.submittedBy ?? '',
        body: row.changeNote ?? '',
        blockId: '',
        createdAt: row.submittedAt,
      });
    if (row.status === 'SCHEDULED' && row.publishAt)
      entries.push({
        id: `${row.id}:sch`,
        kind: 'SCHEDULED',
        author: '',
        body: row.publishAt.toISOString(),
        blockId: '',
        createdAt: row.updatedAt,
      });
    if (row.publishedAt)
      entries.push({
        id: `${row.id}:pub`,
        kind: 'PUBLISHED',
        author: row.publishedBy ?? '',
        body: '',
        blockId: '',
        createdAt: row.publishedAt,
      });
    return entries.sort((left, right) => +left.createdAt - +right.createdAt);
  }

  async addComment(
    spec: KindSpec,
    versionId: string,
    body: string,
    blockId: string | undefined,
    actor?: string,
  ) {
    await this.version(spec, versionId);
    if (!body?.trim()) throw invalid('Comentário vazio');
    if (blockId && !UUID_RE.test(blockId)) throw invalid('block_id inválido');
    const id = newId();
    const row = {
      id,
      contentKind: spec.kind,
      versionId,
      blockId: blockId || null,
      author: actor || 'admin',
      body: body.trim().slice(0, 4000),
    };
    await this.db.insert(reviewComment).values(row);
    return { ...row, kind: 'COMMENT', blockId: row.blockId ?? '', createdAt: new Date() };
  }

  /* ------------------------------------------------------------------ internos */

  /** Recusa opção desconhecida ou valor inválido; cor difícil de ler vira aviso. */
  private checkTokens(tokens: unknown, issues: ValidationIssue[]): ThemeTokens {
    const values = (tokens && typeof tokens === 'object' ? tokens : {}) as Record<
      string,
      unknown
    >;
    for (const [key, value] of Object.entries(values)) {
      const definition = THEME_TOKENS.find((token) => token.key === key);
      const problem = definition
        ? themeTokenError(definition, value)
        : `Opção de tema desconhecida: ${key}`;
      if (problem) throw invalid(problem);
    }
    issues.push(
      ...themeContrastWarnings(values).map(({ tokenKey, message }) => ({
        severity: 'WARNING' as const,
        code: 'LOW_CONTRAST',
        fieldPath: tokenKey,
        message,
      })),
    );
    return resolveTheme(values);
  }

  /** Garante IDs, tipos conhecidos, props como objeto e regras de contêiner. */
  async normalizeTree(
    tree: BlockNode[],
    issues: ValidationIssue[],
  ): Promise<BlockNode[]> {
    const types = new Map(
      (await this.blockTypes.all()).map((blockType) => [blockType.code, blockType]),
    );
    const seen = new Set<string>();
    const fix = (nodes: BlockNode[]): BlockNode[] =>
      nodes.map((node) => {
        if (!node || typeof node !== 'object') throw invalid('Bloco inválido na árvore');
        const blockType = types.get(node.type);
        if (!blockType) throw invalid(`Tipo de bloco desconhecido: ${node.type}`);
        let id = typeof node.id === 'string' && UUID_RE.test(node.id) ? node.id : newId();
        if (seen.has(id)) id = newId();
        seen.add(id);
        if (!blockType.isEnabled)
          issues.push({
            severity: 'WARNING',
            code: 'BLOCK_DISABLED',
            blockId: id,
            message: `O bloco ${blockType.name} foi desativado`,
          });
        if (node.dataSourceId && !UUID_RE.test(node.dataSourceId))
          throw invalid(`dataSourceId inválido no bloco ${id}`);
        if (blockType.supportsDataSource && !node.dataSourceId)
          issues.push({
            severity: 'WARNING',
            code: 'DATA_SOURCE_MISSING',
            blockId: id,
            message: `${blockType.name} sem fonte de dados`,
          });
        if (node.children?.length && !blockType.isContainer)
          throw invalid(`${blockType.name} não aceita blocos dentro`);
        return {
          id,
          type: node.type,
          name: node.name ?? null,
          props: node.props && typeof node.props === 'object' ? node.props : {},
          dataSourceId: node.dataSourceId ?? null,
          locked: !!node.locked,
          hidden: !!node.hidden,
          slot: node.slot ?? 'children',
          layout: node.layout,
          children: blockType.isContainer ? fix(node.children ?? []) : undefined,
        };
      });
    return fix(tree);
  }

  /**
   * Árvore do idioma: props do idioma padrão + campos traduzidos (fallback no padrão).
   */
  private localizedTree(
    doc: PageDocument,
    locale: string,
    isDefault: boolean,
    translatable: Map<string, Set<string>>,
  ) {
    let missing = 0;
    const translations = doc.translations?.[locale] ?? {};
    const map = (nodes: BlockNode[]): unknown[] =>
      nodes
        .filter((node) => !node.hidden)
        .map((node) => {
          const fields = translatable.get(node.type) ?? new Set<string>();
          let props = node.props;
          if (!isDefault && fields.size) {
            const own = pickTranslatable(node.props, fields);
            const translated = translations[node.id] ?? {};
            for (const key of Object.keys(own))
              if (translated[key] == null || translated[key] === '') missing++;
            props = { ...node.props, ...pickTranslatable(translated, fields) };
          }
          return {
            id: node.id,
            type: node.type,
            props,
            dataSourceId: node.dataSourceId ?? null,
            slot: node.slot ?? 'children',
            children: node.children ? map(node.children) : [],
          };
        });
    return { tree: map(doc.tree), missing };
  }
}
