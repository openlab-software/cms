import {
  BadRequestException, Body, Controller, Delete, Get, Headers, HttpCode, Param, Patch, Post, Put, Query,
} from '@nestjs/common';
import { fromJsonBytes, toStruct, toTimestamp, toValue } from '@cms/service-kit';
import { actor, siteIdFrom } from '../infra/context.js';
import { rpc } from '../infra/grpc.js';
import { plain } from '../infra/plain.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
type H = string | undefined;
const kindOf = (k: string) => `CONTENT_KIND_${(k ?? '').toUpperCase()}`;
const ref = (kind: string, versionId: string) => ({ kind: kindOf(kind), versionId });

/**
 * API REST do painel administrativo (contrato em packages/contracts/openapi/bff.openapi.yaml).
 * MVP SEM AUTENTICAÇÃO: rodar apenas em rede interna.
 */
@Controller('admin/v1')
export class AdminController {
  /* ---------------- site e blocos ---------------- */

  @Get('site')
  async site(@Headers('x-site-id') sid: H) {
    const siteId = await siteIdFrom(sid);
    const [s, l] = await Promise.all([rpc.sites().GetSite({ siteId }), rpc.sites().ListSiteLocales({ siteId })]);
    return { ...(plain(s.site) as object), locales: plain(l.locales) };
  }

  @Get('block-types')
  async blockTypes(@Headers('x-site-id') sid: H) {
    return plain((await rpc.blockTypes().ListBlockTypes({ siteId: await siteIdFrom(sid) })).blockTypes);
  }

  /* ---------------- páginas ---------------- */

  @Get('pages')
  async pages(@Headers('x-site-id') sid: H, @Query('q') q?: string, @Query('limit') limit?: string) {
    const r = await rpc.pages().ListPages({ siteId: await siteIdFrom(sid), search: q ?? '', page: { limit: Number(limit) || 100 } });
    return { items: plain(r.pages), nextCursor: r.pageInfo?.nextCursor || undefined };
  }

  @Post('pages')
  async createPage(@Headers('x-site-id') sid: H, @Headers('x-cms-actor') who: H, @Body() b: any) {
    const r = await rpc.pages().CreatePage({
      siteId: await siteIdFrom(sid), parentPageId: b.parentPageId ?? '', pageType: b.pageType ?? 'INSTITUTIONAL', templateId: b.templateId ?? '',
      title: b.title, locale: b.locale ?? '', slug: b.slug ?? '', copyFromPageId: b.copyFromPageId ?? '', actor: actor(who),
    });
    return { ...(plain(r.page) as object), draftVersionId: r.draftVersionId };
  }

  @Get('pages/:id')
  async page(@Param('id') id: string) { return plain((await rpc.pages().GetPage({ pageId: id })).page); }

  @Delete('pages/:id')
  @HttpCode(204)
  async deletePage(@Param('id') id: string, @Headers('x-cms-actor') who: H) { await rpc.pages().DeletePage({ pageId: id, actor: actor(who) }); }

  @Put('pages/:id/active')
  async active(@Param('id') id: string, @Body() b: { active: boolean }, @Headers('x-cms-actor') who: H) {
    return plain((await rpc.pages().SetPageActive({ pageId: id, active: !!b.active, actor: actor(who) })).page);
  }

  /* ---------------- versionamento (padrão único) ---------------- */

  @Get('items/:kind/:itemId/versions')
  async versions(@Param('kind') kind: string, @Param('itemId') itemId: string) {
    return { items: plain((await rpc.publishing().ListVersions({ kind: kindOf(kind), itemId })).versions) };
  }

  @Post('items/:kind/:itemId/drafts')
  async createDraft(@Param('kind') kind: string, @Param('itemId') itemId: string, @Body() b: any, @Headers('x-cms-actor') who: H) {
    return plain((await rpc.publishing().CreateDraft({ kind: kindOf(kind), itemId, basedOnVersionId: b?.basedOnVersionId ?? '', actor: actor(who) })).version);
  }

  @Post('items/:kind/:itemId/unpublish')
  @HttpCode(204)
  async unpublish(@Param('kind') kind: string, @Param('itemId') itemId: string, @Headers('x-cms-actor') who: H) {
    await rpc.publishing().Unpublish({ kind: kindOf(kind), itemId, actor: actor(who) });
  }

  @Get('versions/:kind/:versionId')
  async version(@Param('kind') kind: string, @Param('versionId') versionId: string) {
    return plain((await rpc.publishing().GetVersion({ ref: ref(kind, versionId) })).version);
  }

  @Patch('versions/:kind/:versionId')
  async patchDraft(@Param('kind') kind: string, @Param('versionId') versionId: string, @Body() b: any, @Headers('x-cms-actor') who: H) {
    const operations = (b.operations ?? []).map((o: any) => ({ op: o.op, path: o.path, from: o.from ?? '', value: o.value === undefined ? undefined : toValue(o.value) }));
    return plain(await rpc.publishing().PatchDraft({ ref: ref(kind, versionId), expectedRowVersion: Number(b.rowVersion), operations, actor: actor(who) }));
  }

  @Delete('versions/:kind/:versionId')
  @HttpCode(204)
  async discard(@Param('kind') kind: string, @Param('versionId') versionId: string) {
    await rpc.publishing().DiscardDraft({ ref: ref(kind, versionId) });
  }

  @Get('versions/:kind/:versionId/validation')
  async validation(@Param('kind') kind: string, @Param('versionId') versionId: string) {
    return plain((await rpc.publishing().ValidateVersion({ ref: ref(kind, versionId) })).issues);
  }

  @Post('versions/:kind/:versionId/transitions')
  async transition(@Param('kind') kind: string, @Param('versionId') versionId: string, @Body() b: any, @Headers('x-cms-actor') who: H) {
    const r = ref(kind, versionId);
    const a = actor(who);
    const p = rpc.publishing();
    switch (b.action) {
      case 'PUBLISH':
        return plain(await p.Publish({ ref: r, changeNote: b.changeNote ?? '', emergency: !!b.emergency, emergencyReason: b.emergencyReason ?? '', actor: a }));
      case 'SUBMIT':
        return { version: plain((await p.SubmitForReview({ ref: r, changeNote: b.changeNote ?? '', actor: a })).version) };
      case 'APPROVE':
      case 'REQUEST_CHANGES':
      case 'WITHDRAW': {
        const decision = { APPROVE: 'APPROVED', REQUEST_CHANGES: 'CHANGES_REQUESTED', WITHDRAW: 'WITHDRAWN' }[b.action as 'APPROVE'];
        return { version: plain((await p.ReviewVersion({ ref: r, decision, comment: b.comment ?? '', actor: a })).version) };
      }
      case 'SCHEDULE': {
        const at = new Date(b.publishAt);
        if (Number.isNaN(at.getTime())) throw new BadRequestException('publishAt inválido (ISO 8601)');
        const until = b.unpublishAt ? new Date(b.unpublishAt) : null;
        return { version: plain((await p.Schedule({ ref: r, publishAt: toTimestamp(at), unpublishAt: until ? toTimestamp(until) : null, actor: a })).version) };
      }
      case 'CANCEL_SCHEDULE':
        return { version: plain((await p.CancelSchedule({ ref: r, actor: a })).version) };
      case 'RESTORE':
        return { version: plain((await p.RestoreVersion({ ref: r, actor: a })).draft) };
      default:
        throw new BadRequestException(`Ação desconhecida: ${b.action}`);
    }
  }

  @Get('versions/:kind/:versionId/comments')
  async comments(@Param('kind') kind: string, @Param('versionId') versionId: string) {
    return plain((await rpc.publishing().ListReviewComments({ ref: ref(kind, versionId) })).entries);
  }

  @Post('versions/:kind/:versionId/comments')
  async addComment(@Param('kind') kind: string, @Param('versionId') versionId: string, @Body() b: any, @Headers('x-cms-actor') who: H) {
    return plain((await rpc.publishing().AddReviewComment({ ref: ref(kind, versionId), blockId: b.blockId ?? '', body: b.body ?? '', actor: actor(who) })).entry);
  }

  @Get('reviews')
  async reviews(@Headers('x-site-id') sid: H) {
    return plain((await rpc.publishing().ListReviewQueue({ siteId: await siteIdFrom(sid) })).items);
  }

  @Get('workflows/:kind')
  async workflow(@Headers('x-site-id') sid: H, @Param('kind') kind: string) {
    return plain((await rpc.workflows().GetWorkflow({ siteId: await siteIdFrom(sid), kind: kindOf(kind) })).workflow);
  }

  @Put('workflows/:kind')
  async saveWorkflow(@Headers('x-site-id') sid: H, @Param('kind') kind: string, @Body() b: any, @Headers('x-cms-actor') who: H) {
    return plain((await rpc.workflows().UpsertWorkflow({
      siteId: await siteIdFrom(sid), actor: actor(who),
      workflow: { kind: kindOf(kind), requireApproval: !!b.requireApproval, allowSelfApproval: b.allowSelfApproval !== false, approvers: b.approvers ?? [] },
    })).workflow);
  }

  /* ---------------- fragmentos (cabeçalho, rodapé...) ---------------- */

  @Get('content/:kind')
  async contentItems(@Headers('x-site-id') sid: H, @Param('kind') kind: string) {
    return { items: plain((await rpc.contentItems().ListItems({ siteId: await siteIdFrom(sid), kind: kindOf(kind) })).items) };
  }

  @Post('content/:kind')
  async createItem(@Headers('x-site-id') sid: H, @Param('kind') kind: string, @Body() b: any, @Headers('x-cms-actor') who: H) {
    const r = await rpc.contentItems().CreateItem({
      siteId: await siteIdFrom(sid), kind: kindOf(kind), code: b.code, name: b.name, attributes: toStruct(b.attributes ?? {}), actor: actor(who),
    });
    return { ...(plain(r.item) as object), draftVersionId: r.draftVersionId };
  }

  @Get('content/:kind/:id')
  async item(@Param('kind') kind: string, @Param('id') id: string) {
    return plain((await rpc.contentItems().GetItem({ kind: kindOf(kind), itemId: id })).item);
  }

  @Patch('content/:kind/:id')
  async updateItem(@Param('kind') kind: string, @Param('id') id: string, @Body() b: any, @Headers('x-cms-actor') who: H) {
    return plain((await rpc.contentItems().UpdateItem({
      item: { id, kind: kindOf(kind), name: b.name ?? '', attributes: toStruct(b.attributes ?? {}) }, expectedRowVersion: b.rowVersion ?? 0, actor: actor(who),
    })).item);
  }

  @Delete('content/:kind/:id')
  @HttpCode(204)
  async deleteItem(@Param('kind') kind: string, @Param('id') id: string, @Headers('x-cms-actor') who: H) {
    await rpc.contentItems().DeleteItem({ kind: kindOf(kind), itemId: id, actor: actor(who) });
  }

  /* ---------------- redirects e URLs ---------------- */

  @Get('redirects')
  async redirectsList(@Headers('x-site-id') sid: H, @Query('q') q?: string) {
    return { items: plain((await rpc.redirects().ListRedirects({ siteId: await siteIdFrom(sid), search: q ?? '' })).redirects) };
  }

  private redirectMsg(siteId: string, b: any, id?: string) {
    return {
      id: id ?? '', siteId, sourcePath: b.sourcePath, matchType: b.matchType ?? 'EXACT', targetKind: b.targetKind ?? 'URL', targetUrl: b.targetUrl ?? '',
      targetPageId: b.targetPageId ?? '', statusCode: b.statusCode ?? 301, preserveQuery: b.preserveQuery ?? true, priority: b.priority ?? 100,
      active: b.active ?? true,
    };
  }

  @Post('redirects')
  async createRedirect(@Headers('x-site-id') sid: H, @Body() b: any, @Headers('x-cms-actor') who: H) {
    return plain((await rpc.redirects().UpsertRedirect({ redirect: this.redirectMsg(await siteIdFrom(sid), b), actor: actor(who) })).redirect);
  }

  @Put('redirects/:id')
  async updateRedirect(@Headers('x-site-id') sid: H, @Param('id') id: string, @Body() b: any, @Headers('x-cms-actor') who: H) {
    return plain((await rpc.redirects().UpsertRedirect({ redirect: this.redirectMsg(await siteIdFrom(sid), b, id), actor: actor(who) })).redirect);
  }

  @Delete('redirects/:id')
  @HttpCode(204)
  async deleteRedirect(@Param('id') id: string, @Headers('x-cms-actor') who: H) {
    await rpc.redirects().DeleteRedirect({ redirectId: id, actor: actor(who) });
  }

  @Post('redirects/test')
  async testUrl(@Headers('x-site-id') sid: H, @Body() b: { url: string }) {
    return plain(await rpc.redirects().TestUrl({ siteId: await siteIdFrom(sid), url: b.url ?? '/' }));
  }

  @Put('pages/:id/routes/:locale')
  async setRoute(@Param('id') id: string, @Param('locale') locale: string, @Body() b: any, @Headers('x-cms-actor') who: H) {
    const r = await rpc.pages().SetPageRoute({
      pageId: id, route: { locale: locale === 'default' ? '' : locale, slug: b.slug ?? '' }, createRedirectFromOldPath: b.createRedirect !== false, actor: actor(who),
    });
    return { ...(plain(r.page) as object), redirectId: r.redirectId || undefined };
  }

  /* ---------------- prévia de blocos de plugins com backend ---------------- */

  @Post('blocks/render')
  async renderBlock(@Headers('x-site-id') sid: H, @Body() b: any) {
    const r = await rpc.plugins().RenderBlock({
      siteId: await siteIdFrom(sid), blockType: b.blockType, props: toStruct(b.props ?? {}), data: toStruct({ value: b.data ?? null }), locale: b.locale ?? '',
    });
    return { html: r.html };
  }

  /* ---------------- coleções, fontes de dados ---------------- */

  @Get('collections')
  async collections(@Headers('x-site-id') sid: H) {
    return plain((await rpc.collections().ListCollections({ siteId: await siteIdFrom(sid) })).collections);
  }

  @Get('collections/:id')
  async collection(@Param('id') id: string) { return plain((await rpc.collections().GetCollection({ collectionId: id })).collection); }

  @Get('collections/:id/items')
  async items(@Headers('x-site-id') sid: H, @Param('id') id: string, @Query('q') q?: string, @Query('limit') limit?: string, @Query('cursor') cursor?: string) {
    const siteId = await siteIdFrom(sid);
    const { collection } = await rpc.collections().GetCollection({ collectionId: id });
    const r = await rpc.items().QueryItems({ siteId, collectionCode: collection.code, query: { search: q ?? '' }, page: { limit: Number(limit) || 20, cursor: cursor ?? '' } });
    return { items: (r.items ?? []).map((i: any) => plain(i.data)), nextCursor: r.pageInfo?.nextCursor || undefined, total: Number(r.pageInfo?.totalEstimate ?? 0) };
  }

  @Get('data-sources')
  async dataSources(@Headers('x-site-id') sid: H, @Query('collectionId') collectionId?: string) {
    return plain((await rpc.dataSources().ListDataSources({ siteId: await siteIdFrom(sid), collectionId: collectionId ?? '' })).dataSources);
  }

  @Post('data-sources/:id/preview')
  async preview(@Param('id') id: string, @Body() b: any) {
    const r = await rpc.dataSources().ResolveDataSource({ dataSourceId: id, params: b?.params ?? {}, useSampleParams: b?.useSampleParams ?? !b?.params });
    return { ...(fromJsonBytes<object>(r.resultJson) ?? {}), fromCache: r.fromCache, stale: r.stale };
  }

  /* ---------------- integrações ---------------- */

  @Get('connectors')
  async connectors() { return plain((await rpc.connectors().ListConnectors({})).connectors); }

  @Get('connections')
  async connections(@Headers('x-site-id') sid: H) {
    return plain((await rpc.connections().ListConnections({ siteId: await siteIdFrom(sid) })).connections);
  }

  @Post('connections/:id/test')
  async testConnection(@Param('id') id: string) { return plain(await rpc.connections().TestConnection({ connectionId: id })); }

  @Get('connections/:id/mappings/:entity')
  async mapping(@Param('id') id: string, @Param('entity') entity: string) {
    return plain((await rpc.mappings().GetMapping({ connectionId: id, entity, direction: 'INBOUND' })).mapping);
  }

  @Put('connections/:id/mappings/:entity')
  async saveMapping(@Param('id') id: string, @Param('entity') entity: string, @Body() b: any, @Headers('x-cms-actor') who: H) {
    return plain((await rpc.mappings().SaveMapping({
      mapping: { connectionId: id, entity, direction: b.direction ?? 'INBOUND', expression: toStruct(b.expression ?? {}) }, actor: actor(who),
    })).mapping);
  }

  @Post('mappings/preview')
  async previewMapping(@Body() b: any) {
    return plain(await rpc.mappings().PreviewMapping({
      connectionId: '', entity: '', expression: toStruct(b.mapping?.expression ?? b.expression ?? {}), samplePayload: toStruct(b.samplePayload ?? {}),
    }));
  }

  /* ---------------- mídia ---------------- */

  @Post('media/uploads')
  async upload(@Headers('x-site-id') sid: H, @Headers('x-cms-actor') who: H, @Body() b: any) {
    return plain(await rpc.assets().CreateUpload({
      siteId: await siteIdFrom(sid), folderId: b.folderId ?? '', filename: b.filename, mimeType: b.mimeType, sizeBytes: String(b.sizeBytes),
      checksumSha256: b.checksumSha256, actor: actor(who),
    }));
  }

  @Post('media/uploads/:id/complete')
  async complete(@Param('id') id: string) { return plain((await rpc.assets().CompleteUpload({ assetId: id })).asset); }

  @Get('media/assets')
  async assets(@Headers('x-site-id') sid: H, @Query('q') q?: string, @Query('kind') kind?: string) {
    return { items: plain((await rpc.assets().ListAssets({ siteId: await siteIdFrom(sid), search: q ?? '', kind: kind ?? '' })).assets) };
  }

  @Delete('media/assets/:id')
  @HttpCode(204)
  async deleteAsset(@Param('id') id: string) { await rpc.assets().DeleteAsset({ assetId: id }); }

  /* ---------------- relacionamento e métricas ---------------- */

  @Get('newsletter/subscribers')
  async subscribers(@Headers('x-site-id') sid: H, @Query('status') status?: string) {
    return { items: plain((await rpc.newsletter().ListSubscribers({ siteId: await siteIdFrom(sid), status: status ?? '' })).subscribers) };
  }

  @Get('metrics/overview')
  async overview(@Headers('x-site-id') sid: H, @Query('from') from?: string, @Query('to') to?: string) {
    return plain((await rpc.metrics().GetOverview({ siteId: await siteIdFrom(sid), range: { from: from ?? '', to: to ?? '' } })).overview);
  }

  /* ---------------- plugins ---------------- */

  @Get('plugins/store')
  async store(@Query('category') category?: string, @Query('q') q?: string) {
    return plain((await rpc.plugins().ListAvailablePlugins({ siteId: '', category: category ?? '', search: q ?? '' })).plugins);
  }

  @Get('plugins/store/:pluginId')
  async storePlugin(@Param('pluginId') pluginId: string) {
    return plain((await rpc.plugins().GetPluginPackage({ pluginId, version: '' })).plugin);
  }

  @Get('plugins/installations')
  async installations(@Headers('x-site-id') sid: H) {
    return plain((await rpc.plugins().ListInstallations({ siteId: await siteIdFrom(sid) })).installations);
  }

  @Post('plugins/installations')
  @HttpCode(202)
  async install(@Headers('x-site-id') sid: H, @Headers('x-cms-actor') who: H, @Body() b: any) {
    return plain((await rpc.plugins().InstallPlugin({
      siteId: await siteIdFrom(sid), pluginId: b.pluginId, version: b.version ?? '', settings: toStruct(b.settings ?? {}),
      secrets: b.secrets ?? {}, acceptedPermissions: b.acceptedPermissions ?? [], actor: actor(who), backendUrl: b.backendUrl ?? '',
    }, { deadlineMs: 60_000 })).installation);
  }

  @Get('plugins/installations/:id')
  async installation(@Headers('x-site-id') sid: H, @Param('id') id: string) {
    const all = (await rpc.plugins().ListInstallations({ siteId: await siteIdFrom(sid) })).installations as any[];
    return plain(all.find((i) => i.id === id) ?? null);
  }

  @Patch('plugins/installations/:id')
  async configure(@Param('id') id: string, @Body() b: any, @Headers('x-cms-actor') who: H) {
    if (typeof b.enabled === 'boolean' && !b.settings && !b.secrets && !b.backendUrl) {
      return plain((await rpc.plugins().SetPluginEnabled({ installationId: id, enabled: b.enabled })).installation);
    }
    return plain((await rpc.plugins().ConfigurePlugin({ installationId: id, settings: toStruct(b.settings ?? {}), secrets: b.secrets ?? {}, actor: actor(who), backendUrl: b.backendUrl ?? '' }, { deadlineMs: 30_000 })).installation);
  }

  @Delete('plugins/installations/:id')
  @HttpCode(202)
  async uninstall(@Param('id') id: string, @Headers('x-cms-actor') who: H) {
    await rpc.plugins().UninstallPlugin({ installationId: id, keepData: true, actor: actor(who) }, { deadlineMs: 60_000 });
    return { status: 'UNINSTALLED' };
  }

  @Get('plugins/installations/:id/log')
  async log(@Param('id') id: string) { return plain((await rpc.plugins().GetInstallationLog({ installationId: id })).steps); }

  @Post('plugins/registry/sync')
  async syncRegistry() { return plain(await rpc.plugins().SyncRegistry({}, { deadlineMs: 60_000 })); }

  @Post('plugins/installations/:id/actions/:action')
  async pluginAction(@Param('id') id: string, @Param('action') action: string, @Body() b: any, @Headers('x-cms-actor') who: H) {
    const r = await rpc.plugins().InvokePluginAction({ installationId: id, action, input: toStruct(b?.input ?? {}), actor: actor(who) }, { deadlineMs: 15_000 });
    return { output: plain(r.output) };
  }
}
