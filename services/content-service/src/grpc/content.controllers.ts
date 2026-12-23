import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import type { Operation } from 'fast-json-patch';
import { BlockTypesService } from '#application/block-types.service.js';
import { PagesService } from '#application/pages.service.js';
import { SiteService } from '#application/site.service.js';
import { SnapshotsService } from '#application/snapshots.service.js';
import { FragmentsService, type Placement } from '#application/fragments.service.js';
import { KINDS, specOf, type KindSpec } from '#application/kinds.js';
import { RedirectsService, type RedirectRow } from '#application/redirects.service.js';
import { ThemesService } from '#application/themes.service.js';
import { VersionsService } from '#application/versions.service.js';
import { WorkflowService, type WorkflowConfig } from '#application/workflow.service.js';
import {
  fromStruct,
  fromTimestamp,
  fromValue,
  invalid,
  toJsonBytes,
  toStruct,
  toTimestamp,
  unimplemented,
} from '#shared.js';
import {
  actorOf,
  fragmentMessage,
  pageMessage,
  themeMessage,
  versionSummary,
} from './mappers.js';

/* eslint-disable @typescript-eslint/no-explicit-any */

@Controller()
export class SiteGrpcController {
  constructor(private readonly sites: SiteService) {}

  private toMessage(site: Awaited<ReturnType<SiteService['get']>>) {
    return { ...site, settings: toStruct(site.settings) };
  }
  @GrpcMethod('SiteService', 'GetSite')
  async getSite(request: { siteId: string }) {
    const id = request.siteId || (await this.sites.defaultSiteId());
    if (!id) throw invalid('site_id obrigatório');
    return { site: this.toMessage(await this.sites.get(id)) };
  }
  @GrpcMethod('SiteService', 'ResolveSiteByHost')
  async byHost(request: { hostname: string }) {
    return { site: this.toMessage(await this.sites.byHost(request.hostname)) };
  }
  @GrpcMethod('SiteService', 'ListSiteLocales')
  async locales(request: { siteId: string }) {
    const rows = await this.sites.locales(request.siteId);
    return {
      locales: rows.map((row) => ({
        locale: row.locale,
        urlPrefix: row.urlPrefix ?? '',
        enabled: row.isEnabled,
        missingTranslationPolicy: row.missingTranslationPolicy,
      })),
    };
  }
}

@Controller()
export class PageGrpcController {
  constructor(private readonly pages: PagesService) {}

  @GrpcMethod('PageService', 'ListPages')
  async list(request: { siteId: string; search?: string; page?: { limit?: number } }) {
    const views = await this.pages.list(
      request.siteId,
      request.search || undefined,
      request.page?.limit,
    );
    return {
      pages: views.map(pageMessage),
      pageInfo: { nextCursor: '', totalEstimate: String(views.length) },
    };
  }
  @GrpcMethod('PageService', 'GetPage')
  async get(request: { pageId: string }) {
    return { page: pageMessage(await this.pages.get(request.pageId)) };
  }
  @GrpcMethod('PageService', 'CreatePage')
  async create(request: any) {
    const created = await this.pages.create({
      siteId: request.siteId,
      parentPageId: request.parentPageId || undefined,
      pageType: request.pageType,
      templateId: request.templateId || undefined,
      title: request.title,
      locale: request.locale,
      slug: request.slug,
      actor: actorOf(request.actor),
    });
    return { page: pageMessage(created), draftVersionId: created.draftVersionId };
  }
  @GrpcMethod('PageService', 'SetPageActive')
  async setActive(request: { pageId: string; active: boolean; actor?: any }) {
    return {
      page: pageMessage(
        await this.pages.setActive(
          request.pageId,
          request.active,
          actorOf(request.actor),
        ),
      ),
    };
  }
  @GrpcMethod('PageService', 'SetPageRoute')
  async setRoute(request: {
    pageId: string;
    route: { locale?: string; slug: string };
    createRedirectFromOldPath?: boolean;
    actor?: any;
  }) {
    const result = await this.pages.setRoute(
      request.pageId,
      request.route?.locale || undefined,
      request.route?.slug ?? '',
      request.createRedirectFromOldPath !== false,
      actorOf(request.actor),
    );
    return { page: pageMessage(result.view), redirectId: result.redirectId };
  }
  @GrpcMethod('PageService', 'DeletePage')
  async remove(request: { pageId: string; actor?: any }) {
    await this.pages.softDelete(request.pageId, actorOf(request.actor));
    return {};
  }
}

@Controller()
export class PublishingGrpcController {
  constructor(private readonly versions: VersionsService) {}

  private async full(spec: KindSpec, versionId: string) {
    const { row, doc } = await this.versions.version(spec, versionId);
    return {
      summary: versionSummary(row, spec),
      document: toStruct(doc as unknown as Record<string, unknown>),
    };
  }

  @GrpcMethod('PublishingService', 'ListVersions')
  async list(request: { kind: string; itemId: string }) {
    const spec = specOf(request.kind);
    const rows = await this.versions.listVersions(spec, request.itemId);
    return {
      versions: rows.map((row: unknown) => versionSummary(row, spec)),
      pageInfo: { nextCursor: '', totalEstimate: String(rows.length) },
    };
  }
  @GrpcMethod('PublishingService', 'GetVersion')
  async get(request: { ref: { kind: string; versionId: string } }) {
    return { version: await this.full(specOf(request.ref?.kind), request.ref.versionId) };
  }
  @GrpcMethod('PublishingService', 'CreateDraft')
  async createDraft(request: {
    kind: string;
    itemId: string;
    basedOnVersionId?: string;
    actor?: any;
  }) {
    const spec = specOf(request.kind);
    const row = await this.versions.createDraft(
      spec,
      request.itemId,
      request.basedOnVersionId || undefined,
      actorOf(request.actor),
    );
    return { version: await this.full(spec, row.id) };
  }
  @GrpcMethod('PublishingService', 'RestoreVersion')
  async restore(request: { ref: { kind: string; versionId: string }; actor?: any }) {
    const spec = specOf(request.ref?.kind);
    const { row } = await this.versions.version(spec, request.ref.versionId);
    const draft = await this.versions.createDraft(
      spec,
      row[spec.headFk],
      row.id,
      actorOf(request.actor),
    );
    return { draft: await this.full(spec, draft.id) };
  }
  @GrpcMethod('PublishingService', 'PatchDraft')
  async patch(request: {
    ref: { kind: string; versionId: string };
    expectedRowVersion: number;
    operations: any[];
    actor?: any;
  }) {
    const operations = (request.operations ?? []).map((input) => {
      const operation: Record<string, unknown> = { op: input.op, path: input.path };
      if (input.from) operation.from = input.from;
      if (['add', 'replace', 'test'].includes(input.op))
        operation.value = fromValue(input.value);
      return operation as unknown as Operation;
    });
    return this.versions.patchDraft(
      specOf(request.ref?.kind),
      request.ref.versionId,
      request.expectedRowVersion,
      operations,
      actorOf(request.actor),
    );
  }
  @GrpcMethod('PublishingService', 'DiscardDraft')
  async discard(request: { ref: { kind: string; versionId: string } }) {
    await this.versions.discardDraft(specOf(request.ref?.kind), request.ref.versionId);
    return {};
  }
  @GrpcMethod('PublishingService', 'ValidateVersion')
  async validate(request: { ref: { kind: string; versionId: string } }) {
    return {
      issues: await this.versions.validate(
        specOf(request.ref?.kind),
        request.ref.versionId,
      ),
    };
  }
  @GrpcMethod('PublishingService', 'SubmitForReview')
  async submit(request: {
    ref: { kind: string; versionId: string };
    changeNote?: string;
    actor?: any;
  }) {
    const spec = specOf(request.ref?.kind);
    return {
      version: versionSummary(
        await this.versions.submit(
          spec,
          request.ref.versionId,
          request.changeNote,
          actorOf(request.actor),
        ),
        spec,
      ),
    };
  }
  @GrpcMethod('PublishingService', 'ReviewVersion')
  async review(request: {
    ref: { kind: string; versionId: string };
    decision: string;
    comment?: string;
    actor?: any;
  }) {
    const spec = specOf(request.ref?.kind);
    return {
      version: versionSummary(
        await this.versions.review(
          spec,
          request.ref.versionId,
          request.decision,
          request.comment,
          actorOf(request.actor),
        ),
        spec,
      ),
    };
  }
  @GrpcMethod('PublishingService', 'Schedule')
  async schedule(request: {
    ref: { kind: string; versionId: string };
    publishAt: any;
    unpublishAt?: any;
    actor?: any;
  }) {
    const spec = specOf(request.ref?.kind);
    const publishAt = fromTimestamp(request.publishAt);
    if (!publishAt) throw invalid('Informe a data de publicação');
    return {
      version: versionSummary(
        await this.versions.schedule(
          spec,
          request.ref.versionId,
          publishAt,
          fromTimestamp(request.unpublishAt),
          actorOf(request.actor),
        ),
        spec,
      ),
    };
  }
  @GrpcMethod('PublishingService', 'CancelSchedule')
  async cancel(request: { ref: { kind: string; versionId: string }; actor?: any }) {
    const spec = specOf(request.ref?.kind);
    return {
      version: versionSummary(
        await this.versions.cancelSchedule(
          spec,
          request.ref.versionId,
          actorOf(request.actor),
        ),
        spec,
      ),
    };
  }
  @GrpcMethod('PublishingService', 'Publish')
  async publish(request: {
    ref: { kind: string; versionId: string };
    changeNote?: string;
    emergency?: boolean;
    emergencyReason?: string;
    actor?: any;
  }) {
    const spec = specOf(request.ref?.kind);
    const result = await this.versions.publish(spec, request.ref.versionId, {
      changeNote: request.changeNote,
      actor: actorOf(request.actor),
      emergency: !!request.emergency,
      emergencyReason: request.emergencyReason,
    });
    return {
      version: versionSummary(result.version, spec),
      publishedLocales: result.published,
      skippedLocales: result.skipped,
    };
  }
  @GrpcMethod('PublishingService', 'Unpublish')
  async unpublish(request: { kind: string; itemId: string; actor?: any }) {
    await this.versions.unpublish(
      specOf(request.kind),
      request.itemId,
      actorOf(request.actor),
    );
    return {};
  }
  @GrpcMethod('PublishingService', 'ListReviewQueue')
  async queue(request: { siteId: string }) {
    const rows = await this.versions.reviewQueue(request.siteId);
    return {
      items: rows.map((row) => ({
        version: versionSummary(row.row, KINDS[row.kind]),
        title: row.title,
        path: row.path,
        submittedBy: row.row.submittedBy ?? '',
        submittedAt: toTimestamp(row.row.submittedAt),
      })),
    };
  }
  @GrpcMethod('PublishingService', 'ListReviewComments')
  async comments(request: { ref: { kind: string; versionId: string } }) {
    const rows = await this.versions.reviewEntries(
      specOf(request.ref?.kind),
      request.ref.versionId,
    );
    return {
      entries: rows.map((row) => ({ ...row, createdAt: toTimestamp(row.createdAt) })),
    };
  }
  @GrpcMethod('PublishingService', 'AddReviewComment')
  async comment(request: {
    ref: { kind: string; versionId: string };
    blockId?: string;
    body: string;
    actor?: any;
  }) {
    const entry = await this.versions.addComment(
      specOf(request.ref?.kind),
      request.ref.versionId,
      request.body,
      request.blockId || undefined,
      actorOf(request.actor),
    );
    return { entry: { ...entry, createdAt: toTimestamp(entry.createdAt) } };
  }
}

@Controller()
export class WorkflowGrpcController {
  constructor(private readonly workflows: WorkflowService) {}
  private toMessage(config: WorkflowConfig) {
    return {
      kind: `CONTENT_KIND_${config.kind}`,
      requireApproval: config.requireApproval,
      allowSelfApproval: config.allowSelfApproval,
      approvers: config.approvers,
    };
  }
  @GrpcMethod('WorkflowService', 'GetWorkflow')
  async get(request: { siteId: string; kind: string }) {
    return {
      workflow: this.toMessage(
        await this.workflows.get(request.siteId, specOf(request.kind).kind),
      ),
    };
  }
  @GrpcMethod('WorkflowService', 'UpsertWorkflow')
  async upsert(request: { siteId: string; workflow: any; actor?: any }) {
    const workflow = request.workflow ?? {};
    return {
      workflow: this.toMessage(
        await this.workflows.upsert(
          request.siteId,
          {
            kind: specOf(workflow.kind).kind,
            requireApproval: !!workflow.requireApproval,
            allowSelfApproval: workflow.allowSelfApproval !== false,
            approvers: workflow.approvers ?? [],
          },
          actorOf(request.actor),
        ),
      ),
    };
  }
}

/**
 * Fragmentos e temas: itens publicáveis que não têm serviço próprio (páginas têm o
 * PageService).
 */
@Controller()
export class ContentItemGrpcController {
  constructor(
    private readonly fragments: FragmentsService,
    private readonly themes: ThemesService,
  ) {}
  private isTheme(kind: string) {
    const { kind: name } = specOf(kind);
    if (name === 'PAGE') throw unimplemented('Páginas usam o PageService');
    return name === 'THEME';
  }
  @GrpcMethod('ContentItemService', 'ListItems')
  async list(request: { siteId: string; kind: string }) {
    const items = this.isTheme(request.kind)
      ? (await this.themes.list(request.siteId)).map(themeMessage)
      : (await this.fragments.list(request.siteId)).map(fragmentMessage);
    return { items, pageInfo: { nextCursor: '', totalEstimate: String(items.length) } };
  }
  @GrpcMethod('ContentItemService', 'GetItem')
  async get(request: { kind: string; itemId: string }) {
    return {
      item: this.isTheme(request.kind)
        ? themeMessage(await this.themes.get(request.itemId))
        : fragmentMessage(await this.fragments.get(request.itemId)),
    };
  }
  @GrpcMethod('ContentItemService', 'CreateItem')
  async create(request: {
    siteId: string;
    kind: string;
    code: string;
    name: string;
    attributes?: any;
    actor?: any;
  }) {
    const attributes = fromStruct(request.attributes) as {
      placement?: Placement;
      tokens?: Record<string, unknown>;
    };
    if (this.isTheme(request.kind)) {
      const created = await this.themes.create(
        request.siteId,
        request.name,
        attributes.tokens,
        actorOf(request.actor),
      );
      return {
        item: themeMessage(created),
        draftVersionId: created.theme.draftVersionId,
      };
    }
    const created = await this.fragments.create(
      request.siteId,
      request.code,
      request.name,
      attributes.placement ?? {},
      actorOf(request.actor),
    );
    return { item: fragmentMessage(created), draftVersionId: created.draftVersionId };
  }
  @GrpcMethod('ContentItemService', 'UpdateItem')
  async update(request: { item: any; expectedRowVersion?: number; actor?: any }) {
    const attributes = fromStruct(request.item?.attributes) as {
      placement?: Placement;
      isDefault?: boolean;
    };
    const actor = actorOf(request.actor);
    if (this.isTheme(request.item?.kind)) {
      if (request.item.name)
        await this.themes.rename(
          request.item.id,
          request.item.name,
          request.expectedRowVersion || undefined,
          actor,
        );
      return {
        item: themeMessage(
          attributes.isDefault
            ? await this.themes.activate(request.item.id, actor)
            : await this.themes.get(request.item.id),
        ),
      };
    }
    return {
      item: fragmentMessage(
        await this.fragments.update(
          request.item.id,
          { name: request.item.name || undefined, placement: attributes.placement },
          request.expectedRowVersion || undefined,
          actor,
        ),
      ),
    };
  }
  @GrpcMethod('ContentItemService', 'DeleteItem')
  async remove(request: { kind: string; itemId: string; actor?: any }) {
    await (this.isTheme(request.kind) ? this.themes : this.fragments).remove(
      request.itemId,
      actorOf(request.actor),
    );
    return {};
  }
}

@Controller()
export class RedirectGrpcController {
  constructor(private readonly redirects: RedirectsService) {}
  private toMessage(redirectRow: RedirectRow) {
    return {
      id: redirectRow.id,
      siteId: redirectRow.siteId,
      sourcePath: redirectRow.sourcePath,
      matchType: redirectRow.matchType,
      targetKind: redirectRow.targetKind,
      targetUrl: redirectRow.targetUrl ?? '',
      targetPageId: redirectRow.targetPageId ?? '',
      statusCode: redirectRow.statusCode,
      preserveQuery: redirectRow.preserveQuery,
      priority: redirectRow.priority,
      active: redirectRow.isActive,
      hitCount: String(redirectRow.hitCount),
    };
  }
  @GrpcMethod('RedirectService', 'ListRedirects')
  async list(request: { siteId: string; search?: string }) {
    const rows = await this.redirects.list(request.siteId, request.search || undefined);
    return {
      redirects: rows.map((row) => this.toMessage(row)),
      pageInfo: { nextCursor: '', totalEstimate: String(rows.length) },
    };
  }
  @GrpcMethod('RedirectService', 'UpsertRedirect')
  async upsert(request: { redirect: any; actor?: any }) {
    const item = request.redirect ?? {};
    if (!item.siteId) throw invalid('site_id obrigatório');
    const saved = await this.redirects.upsert(
      item.siteId,
      {
        id: item.id || undefined,
        sourcePath: item.sourcePath,
        matchType: item.matchType || 'EXACT',
        targetKind: item.targetKind || 'URL',
        targetUrl: item.targetUrl,
        targetPageId: item.targetPageId || null,
        statusCode: item.statusCode,
        preserveQuery: item.preserveQuery,
        priority: item.priority || 100,
        isActive: item.active,
      },
      actorOf(request.actor),
    );
    return { redirect: this.toMessage(saved) };
  }
  @GrpcMethod('RedirectService', 'DeleteRedirect')
  async remove(request: { redirectId: string }) {
    await this.redirects.remove(request.redirectId);
    return {};
  }
  @GrpcMethod('RedirectService', 'TestUrl')
  test(request: { siteId: string; url: string }) {
    return this.redirects.test(request.siteId, request.url || '/');
  }
  @GrpcMethod('RedirectService', 'MatchRedirect')
  async match(request: { siteId: string; path: string; queryString?: string }) {
    const matched = await this.redirects.match(
      request.siteId,
      request.path,
      request.queryString ?? '',
    );
    return matched.found
      ? matched
      : { found: false, location: '', statusCode: 0, redirectId: '' };
  }
}

@Controller()
export class BlockTypeGrpcController {
  constructor(private readonly types: BlockTypesService) {}

  private toMessage(blockType: any) {
    return {
      code: blockType.code,
      name: blockType.name,
      category: blockType.category,
      isContainer: blockType.isContainer,
      propsSchema: toStruct(blockType.propsSchema),
      defaultProps: toStruct(blockType.defaultProps),
      supportsDataSource: blockType.supportsDataSource,
      rendererKey: blockType.rendererKey,
      hydrate: blockType.hydrate,
      schemaVersion: blockType.schemaVersion,
      icon: blockType.icon ?? '',
      pluginId:
        blockType.rendererKey.includes('/') && !blockType.rendererKey.startsWith('core/')
          ? blockType.rendererKey.replace(/^backend:/, '').split('/')[0]
          : '',
      enabledForSite: blockType.enabledForSite ?? blockType.isEnabled,
    };
  }
  @GrpcMethod('BlockTypeService', 'ListBlockTypes')
  async list(request: { siteId: string }) {
    return {
      blockTypes: (await this.types.listForSite(request.siteId)).map((blockType) =>
        this.toMessage(blockType),
      ),
    };
  }
  @GrpcMethod('BlockTypeService', 'RegisterBlockType')
  async register(request: { blockType: any }) {
    const body = request.blockType;
    const saved = await this.types.register({
      code: body.code,
      name: body.name,
      category: body.category,
      isContainer: !!body.isContainer,
      propsSchema: fromStruct(body.propsSchema),
      defaultProps: fromStruct(body.defaultProps),
      supportsDataSource: !!body.supportsDataSource,
      rendererKey: body.rendererKey,
      hydrate: (body.hydrate || 'none') as 'none',
      schemaVersion: body.schemaVersion,
      icon: body.icon || null,
    });
    return { blockType: this.toMessage(saved) };
  }
  @GrpcMethod('BlockTypeService', 'UnregisterBlockType')
  async unregister(request: { code: string }) {
    await this.types.unregister(request.code);
    return {};
  }
}

@Controller()
export class SnapshotGrpcController {
  constructor(private readonly snapshots: SnapshotsService) {}

  @GrpcMethod('SnapshotService', 'MatchRoute')
  async match(request: { siteId: string; path: string; localeHint?: string }) {
    const matched = await this.snapshots.match(
      request.siteId,
      request.path,
      request.localeHint,
    );
    if (!matched.found) return { found: false, locale: matched.locale };
    return {
      found: true,
      pageId: matched.pageId,
      versionId: matched.versionId,
      locale: matched.locale,
      routeParams: matched.routeParams,
      isPattern: matched.isPattern,
      snapshotJson: toJsonBytes(matched.snapshot),
      layoutCss: matched.layoutCss,
      layoutCssHash: matched.layoutCssHash,
    };
  }
  @GrpcMethod('SnapshotService', 'ListPublishedFragments')
  async fragments(request: { siteId: string; locale?: string }) {
    const rows = await this.snapshots.publishedFragments(request.siteId, request.locale);
    return {
      fragments: rows.map((row) => ({
        code: row.code,
        versionId: row.versionId,
        snapshotJson: toJsonBytes(row.snapshot),
        layoutCss: row.layoutCss,
        placement: toStruct(row.placement),
      })),
    };
  }
  @GrpcMethod('SnapshotService', 'GetPublishedTheme')
  theme(request: { siteId: string }) {
    return this.snapshots.publishedTheme(request.siteId);
  }
  @GrpcMethod('SnapshotService', 'ListPublishedPaths')
  async paths(request: { siteId: string }) {
    const rows = await this.snapshots.publishedPaths(request.siteId);
    return {
      paths: rows.map((row) => ({
        locale: row.locale,
        path: row.path,
        lastPublishedAt: toTimestamp(row.lastPublishedAt),
      })),
    };
  }
}
