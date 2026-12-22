import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import type { Operation } from 'fast-json-patch';
import { BlockTypesService } from '../application/block-types.service.js';
import { PagesService } from '../application/pages.service.js';
import { SiteService } from '../application/site.service.js';
import { SnapshotsService } from '../application/snapshots.service.js';
import { FragmentsService, type Placement } from '../application/fragments.service.js';
import { KINDS, specOf, type KindSpec } from '../application/kinds.js';
import { RedirectsService, type RedirectRow } from '../application/redirects.service.js';
import { VersionsService } from '../application/versions.service.js';
import { WorkflowService, type WorkflowConfig } from '../application/workflow.service.js';
import { fromStruct, fromTimestamp, fromValue, invalid, toJsonBytes, toStruct, toTimestamp, unimplemented } from '../shared.js';
import { actorOf, fragmentMessage, pageMessage, versionSummary } from './mappers.js';

/* eslint-disable @typescript-eslint/no-explicit-any */

@Controller()
export class SiteGrpcController {
  constructor(private readonly sites: SiteService) {}

  private msg(s: Awaited<ReturnType<SiteService['get']>>) {
    return { ...s, settings: toStruct(s.settings) };
  }
  @GrpcMethod('SiteService', 'GetSite')
  async getSite(r: { siteId: string }) {
    const id = r.siteId || (await this.sites.defaultSiteId());
    if (!id) throw invalid('site_id obrigatório');
    return { site: this.msg(await this.sites.get(id)) };
  }
  @GrpcMethod('SiteService', 'ResolveSiteByHost')
  async byHost(r: { hostname: string }) { return { site: this.msg(await this.sites.byHost(r.hostname)) }; }
  @GrpcMethod('SiteService', 'ListSiteLocales')
  async locales(r: { siteId: string }) {
    const rows = await this.sites.locales(r.siteId);
    return { locales: rows.map((l) => ({ locale: l.locale, urlPrefix: l.urlPrefix ?? '', enabled: l.isEnabled, missingTranslationPolicy: l.missingTranslationPolicy })) };
  }
}

@Controller()
export class PageGrpcController {
  constructor(private readonly pages: PagesService) {}

  @GrpcMethod('PageService', 'ListPages')
  async list(r: { siteId: string; search?: string; page?: { limit?: number } }) {
    const views = await this.pages.list(r.siteId, r.search || undefined, r.page?.limit);
    return { pages: views.map(pageMessage), pageInfo: { nextCursor: '', totalEstimate: String(views.length) } };
  }
  @GrpcMethod('PageService', 'GetPage')
  async get(r: { pageId: string }) { return { page: pageMessage(await this.pages.get(r.pageId)) }; }
  @GrpcMethod('PageService', 'CreatePage')
  async create(r: any) {
    const v = await this.pages.create({
      siteId: r.siteId, parentPageId: r.parentPageId || undefined, pageType: r.pageType, templateId: r.templateId || undefined,
      title: r.title, locale: r.locale, slug: r.slug, actor: actorOf(r.actor),
    });
    return { page: pageMessage(v), draftVersionId: v.draftVersionId };
  }
  @GrpcMethod('PageService', 'SetPageActive')
  async setActive(r: { pageId: string; active: boolean; actor?: any }) {
    return { page: pageMessage(await this.pages.setActive(r.pageId, r.active, actorOf(r.actor))) };
  }
  @GrpcMethod('PageService', 'SetPageRoute')
  async setRoute(r: { pageId: string; route: { locale?: string; slug: string }; createRedirectFromOldPath?: boolean; actor?: any }) {
    const res = await this.pages.setRoute(r.pageId, r.route?.locale || undefined, r.route?.slug ?? '', r.createRedirectFromOldPath !== false, actorOf(r.actor));
    return { page: pageMessage(res.view), redirectId: res.redirectId };
  }
  @GrpcMethod('PageService', 'DeletePage')
  async remove(r: { pageId: string; actor?: any }) { await this.pages.softDelete(r.pageId, actorOf(r.actor)); return {}; }
}

@Controller()
export class PublishingGrpcController {
  constructor(private readonly versions: VersionsService) {}

  private async full(spec: KindSpec, versionId: string) {
    const { row, doc } = await this.versions.version(spec, versionId);
    return { summary: versionSummary(row, spec), document: toStruct(doc as unknown as Record<string, unknown>) };
  }

  @GrpcMethod('PublishingService', 'ListVersions')
  async list(r: { kind: string; itemId: string }) {
    const spec = specOf(r.kind);
    const rows = await this.versions.listVersions(spec, r.itemId);
    return { versions: rows.map((v: unknown) => versionSummary(v, spec)), pageInfo: { nextCursor: '', totalEstimate: String(rows.length) } };
  }
  @GrpcMethod('PublishingService', 'GetVersion')
  async get(r: { ref: { kind: string; versionId: string } }) { return { version: await this.full(specOf(r.ref?.kind), r.ref.versionId) }; }
  @GrpcMethod('PublishingService', 'CreateDraft')
  async createDraft(r: { kind: string; itemId: string; basedOnVersionId?: string; actor?: any }) {
    const spec = specOf(r.kind);
    const row = await this.versions.createDraft(spec, r.itemId, r.basedOnVersionId || undefined, actorOf(r.actor));
    return { version: await this.full(spec, row.id) };
  }
  @GrpcMethod('PublishingService', 'RestoreVersion')
  async restore(r: { ref: { kind: string; versionId: string }; actor?: any }) {
    const spec = specOf(r.ref?.kind);
    const { row } = await this.versions.version(spec, r.ref.versionId);
    const draft = await this.versions.createDraft(spec, row[spec.headFk], row.id, actorOf(r.actor));
    return { draft: await this.full(spec, draft.id) };
  }
  @GrpcMethod('PublishingService', 'PatchDraft')
  async patch(r: { ref: { kind: string; versionId: string }; expectedRowVersion: number; operations: any[]; actor?: any }) {
    const ops = (r.operations ?? []).map((o) => {
      const op: Record<string, unknown> = { op: o.op, path: o.path };
      if (o.from) op.from = o.from;
      if (['add', 'replace', 'test'].includes(o.op)) op.value = fromValue(o.value);
      return op as unknown as Operation;
    });
    return this.versions.patchDraft(specOf(r.ref?.kind), r.ref.versionId, r.expectedRowVersion, ops, actorOf(r.actor));
  }
  @GrpcMethod('PublishingService', 'DiscardDraft')
  async discard(r: { ref: { kind: string; versionId: string } }) { await this.versions.discardDraft(specOf(r.ref?.kind), r.ref.versionId); return {}; }
  @GrpcMethod('PublishingService', 'ValidateVersion')
  async validate(r: { ref: { kind: string; versionId: string } }) { return { issues: await this.versions.validate(specOf(r.ref?.kind), r.ref.versionId) }; }
  @GrpcMethod('PublishingService', 'SubmitForReview')
  async submit(r: { ref: { kind: string; versionId: string }; changeNote?: string; actor?: any }) {
    const spec = specOf(r.ref?.kind);
    return { version: versionSummary(await this.versions.submit(spec, r.ref.versionId, r.changeNote, actorOf(r.actor)), spec) };
  }
  @GrpcMethod('PublishingService', 'ReviewVersion')
  async review(r: { ref: { kind: string; versionId: string }; decision: string; comment?: string; actor?: any }) {
    const spec = specOf(r.ref?.kind);
    return { version: versionSummary(await this.versions.review(spec, r.ref.versionId, r.decision, r.comment, actorOf(r.actor)), spec) };
  }
  @GrpcMethod('PublishingService', 'Schedule')
  async schedule(r: { ref: { kind: string; versionId: string }; publishAt: any; unpublishAt?: any; actor?: any }) {
    const spec = specOf(r.ref?.kind);
    const publishAt = fromTimestamp(r.publishAt);
    if (!publishAt) throw invalid('Informe a data de publicação');
    return { version: versionSummary(await this.versions.schedule(spec, r.ref.versionId, publishAt, fromTimestamp(r.unpublishAt), actorOf(r.actor)), spec) };
  }
  @GrpcMethod('PublishingService', 'CancelSchedule')
  async cancel(r: { ref: { kind: string; versionId: string }; actor?: any }) {
    const spec = specOf(r.ref?.kind);
    return { version: versionSummary(await this.versions.cancelSchedule(spec, r.ref.versionId, actorOf(r.actor)), spec) };
  }
  @GrpcMethod('PublishingService', 'Publish')
  async publish(r: { ref: { kind: string; versionId: string }; changeNote?: string; emergency?: boolean; emergencyReason?: string; actor?: any }) {
    const spec = specOf(r.ref?.kind);
    const res = await this.versions.publish(spec, r.ref.versionId, {
      changeNote: r.changeNote, actor: actorOf(r.actor), emergency: !!r.emergency, emergencyReason: r.emergencyReason,
    });
    return { version: versionSummary(res.version, spec), publishedLocales: res.published, skippedLocales: res.skipped };
  }
  @GrpcMethod('PublishingService', 'Unpublish')
  async unpublish(r: { kind: string; itemId: string; actor?: any }) { await this.versions.unpublish(specOf(r.kind), r.itemId, actorOf(r.actor)); return {}; }
  @GrpcMethod('PublishingService', 'ListReviewQueue')
  async queue(r: { siteId: string }) {
    const rows = await this.versions.reviewQueue(r.siteId);
    return { items: rows.map((q) => ({
      version: versionSummary(q.row, KINDS[q.kind]), title: q.title, path: q.path, submittedBy: q.row.submittedBy ?? '', submittedAt: toTimestamp(q.row.submittedAt),
    })) };
  }
  @GrpcMethod('PublishingService', 'ListReviewComments')
  async comments(r: { ref: { kind: string; versionId: string } }) {
    const rows = await this.versions.reviewEntries(specOf(r.ref?.kind), r.ref.versionId);
    return { entries: rows.map((e) => ({ ...e, createdAt: toTimestamp(e.createdAt) })) };
  }
  @GrpcMethod('PublishingService', 'AddReviewComment')
  async comment(r: { ref: { kind: string; versionId: string }; blockId?: string; body: string; actor?: any }) {
    const e = await this.versions.addComment(specOf(r.ref?.kind), r.ref.versionId, r.body, r.blockId || undefined, actorOf(r.actor));
    return { entry: { ...e, createdAt: toTimestamp(e.createdAt) } };
  }
}

@Controller()
export class WorkflowGrpcController {
  constructor(private readonly workflows: WorkflowService) {}
  private msg(w: WorkflowConfig) {
    return { kind: `CONTENT_KIND_${w.kind}`, requireApproval: w.requireApproval, allowSelfApproval: w.allowSelfApproval, approvers: w.approvers };
  }
  @GrpcMethod('WorkflowService', 'GetWorkflow')
  async get(r: { siteId: string; kind: string }) { return { workflow: this.msg(await this.workflows.get(r.siteId, specOf(r.kind).kind)) }; }
  @GrpcMethod('WorkflowService', 'UpsertWorkflow')
  async upsert(r: { siteId: string; workflow: any; actor?: any }) {
    const w = r.workflow ?? {};
    return { workflow: this.msg(await this.workflows.upsert(r.siteId, {
      kind: specOf(w.kind).kind, requireApproval: !!w.requireApproval, allowSelfApproval: w.allowSelfApproval !== false, approvers: w.approvers ?? [],
    }, actorOf(r.actor))) };
  }
}

@Controller()
export class ContentItemGrpcController {
  constructor(private readonly fragments: FragmentsService) {}
  private only(kind: string) {
    if (specOf(kind).kind !== 'FRAGMENT') throw unimplemented('Pelo ContentItemService, por ora, só fragmentos (páginas têm o PageService)');
  }
  @GrpcMethod('ContentItemService', 'ListItems')
  async list(r: { siteId: string; kind: string }) {
    this.only(r.kind);
    const rows = await this.fragments.list(r.siteId);
    return { items: rows.map(fragmentMessage), pageInfo: { nextCursor: '', totalEstimate: String(rows.length) } };
  }
  @GrpcMethod('ContentItemService', 'GetItem')
  async get(r: { kind: string; itemId: string }) { this.only(r.kind); return { item: fragmentMessage(await this.fragments.get(r.itemId)) }; }
  @GrpcMethod('ContentItemService', 'CreateItem')
  async create(r: { siteId: string; kind: string; code: string; name: string; attributes?: any; actor?: any }) {
    this.only(r.kind);
    const attrs = fromStruct(r.attributes) as { placement?: Placement };
    const v = await this.fragments.create(r.siteId, r.code, r.name, attrs.placement ?? {}, actorOf(r.actor));
    return { item: fragmentMessage(v), draftVersionId: v.draftVersionId };
  }
  @GrpcMethod('ContentItemService', 'UpdateItem')
  async update(r: { item: any; expectedRowVersion?: number; actor?: any }) {
    this.only(r.item?.kind);
    const attrs = fromStruct(r.item.attributes) as { placement?: Placement };
    return { item: fragmentMessage(await this.fragments.update(r.item.id, { name: r.item.name || undefined, placement: attrs.placement }, r.expectedRowVersion || undefined, actorOf(r.actor))) };
  }
  @GrpcMethod('ContentItemService', 'DeleteItem')
  async remove(r: { kind: string; itemId: string; actor?: any }) { this.only(r.kind); await this.fragments.remove(r.itemId, actorOf(r.actor)); return {}; }
}

@Controller()
export class RedirectGrpcController {
  constructor(private readonly redirects: RedirectsService) {}
  private msg(r: RedirectRow) {
    return {
      id: r.id, siteId: r.siteId, sourcePath: r.sourcePath, matchType: r.matchType, targetKind: r.targetKind, targetUrl: r.targetUrl ?? '',
      targetPageId: r.targetPageId ?? '', statusCode: r.statusCode, preserveQuery: r.preserveQuery, priority: r.priority, active: r.isActive,
      hitCount: String(r.hitCount),
    };
  }
  @GrpcMethod('RedirectService', 'ListRedirects')
  async list(r: { siteId: string; search?: string }) {
    const rows = await this.redirects.list(r.siteId, r.search || undefined);
    return { redirects: rows.map((x) => this.msg(x)), pageInfo: { nextCursor: '', totalEstimate: String(rows.length) } };
  }
  @GrpcMethod('RedirectService', 'UpsertRedirect')
  async upsert(r: { redirect: any; actor?: any }) {
    const x = r.redirect ?? {};
    if (!x.siteId) throw invalid('site_id obrigatório');
    const saved = await this.redirects.upsert(x.siteId, {
      id: x.id || undefined, sourcePath: x.sourcePath, matchType: x.matchType || 'EXACT', targetKind: x.targetKind || 'URL',
      targetUrl: x.targetUrl, targetPageId: x.targetPageId || null, statusCode: x.statusCode, preserveQuery: x.preserveQuery,
      priority: x.priority || 100, isActive: x.active,
    }, actorOf(r.actor));
    return { redirect: this.msg(saved) };
  }
  @GrpcMethod('RedirectService', 'DeleteRedirect')
  async remove(r: { redirectId: string }) { await this.redirects.remove(r.redirectId); return {}; }
  @GrpcMethod('RedirectService', 'TestUrl')
  test(r: { siteId: string; url: string }) { return this.redirects.test(r.siteId, r.url || '/'); }
  @GrpcMethod('RedirectService', 'MatchRedirect')
  async match(r: { siteId: string; path: string; queryString?: string }) {
    const m = await this.redirects.match(r.siteId, r.path, r.queryString ?? '');
    return m.found ? m : { found: false, location: '', statusCode: 0, redirectId: '' };
  }
}

@Controller()
export class BlockTypeGrpcController {
  constructor(private readonly types: BlockTypesService) {}

  private msg(t: any) {
    return {
      code: t.code, name: t.name, category: t.category, isContainer: t.isContainer, propsSchema: toStruct(t.propsSchema),
      defaultProps: toStruct(t.defaultProps), supportsDataSource: t.supportsDataSource, rendererKey: t.rendererKey, hydrate: t.hydrate,
      schemaVersion: t.schemaVersion, icon: t.icon ?? '', pluginId: t.rendererKey.includes('/') && !t.rendererKey.startsWith('core/') ? t.rendererKey.replace(/^backend:/, '').split('/')[0] : '',
      enabledForSite: t.enabledForSite ?? t.isEnabled,
    };
  }
  @GrpcMethod('BlockTypeService', 'ListBlockTypes')
  async list(r: { siteId: string }) { return { blockTypes: (await this.types.listForSite(r.siteId)).map((t) => this.msg(t)) }; }
  @GrpcMethod('BlockTypeService', 'RegisterBlockType')
  async register(r: { blockType: any }) {
    const b = r.blockType;
    const saved = await this.types.register({
      code: b.code, name: b.name, category: b.category, isContainer: !!b.isContainer, propsSchema: fromStruct(b.propsSchema),
      defaultProps: fromStruct(b.defaultProps), supportsDataSource: !!b.supportsDataSource, rendererKey: b.rendererKey,
      hydrate: (b.hydrate || 'none') as 'none', schemaVersion: b.schemaVersion, icon: b.icon || null,
    });
    return { blockType: this.msg(saved) };
  }
  @GrpcMethod('BlockTypeService', 'UnregisterBlockType')
  async unregister(r: { code: string }) { await this.types.unregister(r.code); return {}; }
}

@Controller()
export class SnapshotGrpcController {
  constructor(private readonly snapshots: SnapshotsService) {}

  @GrpcMethod('SnapshotService', 'MatchRoute')
  async match(r: { siteId: string; path: string; localeHint?: string }) {
    const m = await this.snapshots.match(r.siteId, r.path, r.localeHint);
    if (!m.found) return { found: false, locale: m.locale };
    return {
      found: true, pageId: m.pageId, versionId: m.versionId, locale: m.locale, routeParams: m.routeParams, isPattern: m.isPattern,
      snapshotJson: toJsonBytes(m.snapshot), layoutCss: m.layoutCss, layoutCssHash: m.layoutCssHash,
    };
  }
  @GrpcMethod('SnapshotService', 'ListPublishedFragments')
  async fragments(r: { siteId: string; locale?: string }) {
    const rows = await this.snapshots.publishedFragments(r.siteId, r.locale);
    return { fragments: rows.map((f) => ({ code: f.code, versionId: f.versionId, snapshotJson: toJsonBytes(f.snapshot), layoutCss: f.layoutCss, placement: toStruct(f.placement) })) };
  }
  @GrpcMethod('SnapshotService', 'ListPublishedPaths')
  async paths(r: { siteId: string }) {
    const rows = await this.snapshots.publishedPaths(r.siteId);
    return { paths: rows.map((p) => ({ locale: p.locale, path: p.path, lastPublishedAt: toTimestamp(p.lastPublishedAt) })) };
  }
}
