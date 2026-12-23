import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { fromJsonBytes, toStruct, toTimestamp, toValue } from '@cms/service-kit';
import { actor, siteIdFrom } from '#infra/context.js';
import { rpc } from '#infra/grpc.js';
import { plain } from '#infra/plain.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
type HeaderValue = string | undefined;
const kindOf = (kind: string) => `CONTENT_KIND_${(kind ?? '').toUpperCase()}`;
const ref = (kind: string, versionId: string) => ({ kind: kindOf(kind), versionId });

/**
 * API REST do painel administrativo (contrato em
 * packages/contracts/openapi/bff.openapi.yaml).
 * AINDA SEM AUTENTICAÇÃO: rodar apenas em rede interna.
 */
@Controller('admin/v1')
export class AdminController {
  /* ---------------- site e blocos ---------------- */

  @Get('site')
  async site(@Headers('x-site-id') siteHeader: HeaderValue) {
    const siteId = await siteIdFrom(siteHeader);
    const [siteResponse, localesResponse] = await Promise.all([
      rpc.sites().GetSite({ siteId }),
      rpc.sites().ListSiteLocales({ siteId }),
    ]);
    return {
      ...(plain(siteResponse.site) as object),
      locales: plain(localesResponse.locales),
    };
  }

  @Get('block-types')
  async blockTypes(@Headers('x-site-id') siteHeader: HeaderValue) {
    return plain(
      (await rpc.blockTypes().ListBlockTypes({ siteId: await siteIdFrom(siteHeader) }))
        .blockTypes,
    );
  }

  /* ---------------- páginas ---------------- */

  @Get('pages')
  async pages(
    @Headers('x-site-id') siteHeader: HeaderValue,
    @Query('q') search?: string,
    @Query('limit') limit?: string,
  ) {
    const response = await rpc.pages().ListPages({
      siteId: await siteIdFrom(siteHeader),
      search: search ?? '',
      page: { limit: Number(limit) || 100 },
    });
    return {
      items: plain(response.pages),
      nextCursor: response.pageInfo?.nextCursor || undefined,
    };
  }

  @Post('pages')
  async createPage(
    @Headers('x-site-id') siteHeader: HeaderValue,
    @Headers('x-cms-actor') who: HeaderValue,
    @Body() body: any,
  ) {
    const response = await rpc.pages().CreatePage({
      siteId: await siteIdFrom(siteHeader),
      parentPageId: body.parentPageId ?? '',
      pageType: body.pageType ?? 'INSTITUTIONAL',
      templateId: body.templateId ?? '',
      title: body.title,
      locale: body.locale ?? '',
      slug: body.slug ?? '',
      copyFromPageId: body.copyFromPageId ?? '',
      actor: actor(who),
    });
    return {
      ...(plain(response.page) as object),
      draftVersionId: response.draftVersionId,
    };
  }

  @Get('pages/:id')
  async page(@Param('id') id: string) {
    return plain((await rpc.pages().GetPage({ pageId: id })).page);
  }

  @Delete('pages/:id')
  @HttpCode(204)
  async deletePage(@Param('id') id: string, @Headers('x-cms-actor') who: HeaderValue) {
    await rpc.pages().DeletePage({ pageId: id, actor: actor(who) });
  }

  @Put('pages/:id/active')
  async active(
    @Param('id') id: string,
    @Body() body: { active: boolean },
    @Headers('x-cms-actor') who: HeaderValue,
  ) {
    return plain(
      (
        await rpc
          .pages()
          .SetPageActive({ pageId: id, active: !!body.active, actor: actor(who) })
      ).page,
    );
  }

  /* ---------------- versionamento (padrão único) ---------------- */

  @Get('items/:kind/:itemId/versions')
  async versions(@Param('kind') kind: string, @Param('itemId') itemId: string) {
    return {
      items: plain(
        (await rpc.publishing().ListVersions({ kind: kindOf(kind), itemId })).versions,
      ),
    };
  }

  @Post('items/:kind/:itemId/drafts')
  async createDraft(
    @Param('kind') kind: string,
    @Param('itemId') itemId: string,
    @Body() body: any,
    @Headers('x-cms-actor') who: HeaderValue,
  ) {
    return plain(
      (
        await rpc.publishing().CreateDraft({
          kind: kindOf(kind),
          itemId,
          basedOnVersionId: body?.basedOnVersionId ?? '',
          actor: actor(who),
        })
      ).version,
    );
  }

  @Post('items/:kind/:itemId/unpublish')
  @HttpCode(204)
  async unpublish(
    @Param('kind') kind: string,
    @Param('itemId') itemId: string,
    @Headers('x-cms-actor') who: HeaderValue,
  ) {
    await rpc.publishing().Unpublish({ kind: kindOf(kind), itemId, actor: actor(who) });
  }

  @Get('versions/:kind/:versionId')
  async version(@Param('kind') kind: string, @Param('versionId') versionId: string) {
    return plain(
      (await rpc.publishing().GetVersion({ ref: ref(kind, versionId) })).version,
    );
  }

  @Patch('versions/:kind/:versionId')
  async patchDraft(
    @Param('kind') kind: string,
    @Param('versionId') versionId: string,
    @Body() body: any,
    @Headers('x-cms-actor') who: HeaderValue,
  ) {
    const operations = (body.operations ?? []).map((operation: any) => ({
      op: operation.op,
      path: operation.path,
      from: operation.from ?? '',
      value: operation.value === undefined ? undefined : toValue(operation.value),
    }));
    return plain(
      await rpc.publishing().PatchDraft({
        ref: ref(kind, versionId),
        expectedRowVersion: Number(body.rowVersion),
        operations,
        actor: actor(who),
      }),
    );
  }

  @Delete('versions/:kind/:versionId')
  @HttpCode(204)
  async discard(@Param('kind') kind: string, @Param('versionId') versionId: string) {
    await rpc.publishing().DiscardDraft({ ref: ref(kind, versionId) });
  }

  @Get('versions/:kind/:versionId/validation')
  async validation(@Param('kind') kind: string, @Param('versionId') versionId: string) {
    return plain(
      (await rpc.publishing().ValidateVersion({ ref: ref(kind, versionId) })).issues,
    );
  }

  @Post('versions/:kind/:versionId/transitions')
  async transition(
    @Param('kind') kind: string,
    @Param('versionId') versionId: string,
    @Body() body: any,
    @Headers('x-cms-actor') who: HeaderValue,
  ) {
    const versionRef = ref(kind, versionId);
    const actorRef = actor(who);
    const publishing = rpc.publishing();
    switch (body.action) {
      case 'PUBLISH':
        return plain(
          await publishing.Publish({
            ref: versionRef,
            changeNote: body.changeNote ?? '',
            emergency: !!body.emergency,
            emergencyReason: body.emergencyReason ?? '',
            actor: actorRef,
          }),
        );
      case 'SUBMIT':
        return {
          version: plain(
            (
              await publishing.SubmitForReview({
                ref: versionRef,
                changeNote: body.changeNote ?? '',
                actor: actorRef,
              })
            ).version,
          ),
        };
      case 'APPROVE':
      case 'REQUEST_CHANGES':
      case 'WITHDRAW': {
        const decision = {
          APPROVE: 'APPROVED',
          REQUEST_CHANGES: 'CHANGES_REQUESTED',
          WITHDRAW: 'WITHDRAWN',
        }[body.action as 'APPROVE'];
        return {
          version: plain(
            (
              await publishing.ReviewVersion({
                ref: versionRef,
                decision,
                comment: body.comment ?? '',
                actor: actorRef,
              })
            ).version,
          ),
        };
      }
      case 'SCHEDULE': {
        const at = new Date(body.publishAt);
        if (Number.isNaN(at.getTime()))
          throw new BadRequestException('publishAt inválido (ISO 8601)');
        const until = body.unpublishAt ? new Date(body.unpublishAt) : null;
        return {
          version: plain(
            (
              await publishing.Schedule({
                ref: versionRef,
                publishAt: toTimestamp(at),
                unpublishAt: until ? toTimestamp(until) : null,
                actor: actorRef,
              })
            ).version,
          ),
        };
      }
      case 'CANCEL_SCHEDULE':
        return {
          version: plain(
            (await publishing.CancelSchedule({ ref: versionRef, actor: actorRef }))
              .version,
          ),
        };
      case 'RESTORE':
        return {
          version: plain(
            (await publishing.RestoreVersion({ ref: versionRef, actor: actorRef })).draft,
          ),
        };
      default:
        throw new BadRequestException(`Ação desconhecida: ${body.action}`);
    }
  }

  @Get('versions/:kind/:versionId/comments')
  async comments(@Param('kind') kind: string, @Param('versionId') versionId: string) {
    return plain(
      (await rpc.publishing().ListReviewComments({ ref: ref(kind, versionId) })).entries,
    );
  }

  @Post('versions/:kind/:versionId/comments')
  async addComment(
    @Param('kind') kind: string,
    @Param('versionId') versionId: string,
    @Body() body: any,
    @Headers('x-cms-actor') who: HeaderValue,
  ) {
    return plain(
      (
        await rpc.publishing().AddReviewComment({
          ref: ref(kind, versionId),
          blockId: body.blockId ?? '',
          body: body.body ?? '',
          actor: actor(who),
        })
      ).entry,
    );
  }

  @Get('reviews')
  async reviews(@Headers('x-site-id') siteHeader: HeaderValue) {
    return plain(
      (await rpc.publishing().ListReviewQueue({ siteId: await siteIdFrom(siteHeader) }))
        .items,
    );
  }

  @Get('workflows/:kind')
  async workflow(
    @Headers('x-site-id') siteHeader: HeaderValue,
    @Param('kind') kind: string,
  ) {
    return plain(
      (
        await rpc
          .workflows()
          .GetWorkflow({ siteId: await siteIdFrom(siteHeader), kind: kindOf(kind) })
      ).workflow,
    );
  }

  @Put('workflows/:kind')
  async saveWorkflow(
    @Headers('x-site-id') siteHeader: HeaderValue,
    @Param('kind') kind: string,
    @Body() body: any,
    @Headers('x-cms-actor') who: HeaderValue,
  ) {
    return plain(
      (
        await rpc.workflows().UpsertWorkflow({
          siteId: await siteIdFrom(siteHeader),
          actor: actor(who),
          workflow: {
            kind: kindOf(kind),
            requireApproval: !!body.requireApproval,
            allowSelfApproval: body.allowSelfApproval !== false,
            approvers: body.approvers ?? [],
          },
        })
      ).workflow,
    );
  }

  /* ---------------- fragmentos (cabeçalho, rodapé...) e temas ---------------- */

  @Get('content/:kind')
  async contentItems(
    @Headers('x-site-id') siteHeader: HeaderValue,
    @Param('kind') kind: string,
  ) {
    return {
      items: plain(
        (
          await rpc
            .contentItems()
            .ListItems({ siteId: await siteIdFrom(siteHeader), kind: kindOf(kind) })
        ).items,
      ),
    };
  }

  @Post('content/:kind')
  async createItem(
    @Headers('x-site-id') siteHeader: HeaderValue,
    @Param('kind') kind: string,
    @Body() body: any,
    @Headers('x-cms-actor') who: HeaderValue,
  ) {
    const response = await rpc.contentItems().CreateItem({
      siteId: await siteIdFrom(siteHeader),
      kind: kindOf(kind),
      code: body.code ?? '',
      name: body.name ?? '',
      attributes: toStruct(body.attributes ?? {}),
      actor: actor(who),
    });
    return {
      ...(plain(response.item) as object),
      draftVersionId: response.draftVersionId,
    };
  }

  @Get('content/:kind/:id')
  async item(@Param('kind') kind: string, @Param('id') id: string) {
    return plain(
      (await rpc.contentItems().GetItem({ kind: kindOf(kind), itemId: id })).item,
    );
  }

  @Patch('content/:kind/:id')
  async updateItem(
    @Param('kind') kind: string,
    @Param('id') id: string,
    @Body() body: any,
    @Headers('x-cms-actor') who: HeaderValue,
  ) {
    return plain(
      (
        await rpc.contentItems().UpdateItem({
          item: {
            id,
            kind: kindOf(kind),
            name: body.name ?? '',
            attributes: toStruct(body.attributes ?? {}),
          },
          expectedRowVersion: body.rowVersion ?? 0,
          actor: actor(who),
        })
      ).item,
    );
  }

  @Delete('content/:kind/:id')
  @HttpCode(204)
  async deleteItem(
    @Param('kind') kind: string,
    @Param('id') id: string,
    @Headers('x-cms-actor') who: HeaderValue,
  ) {
    await rpc
      .contentItems()
      .DeleteItem({ kind: kindOf(kind), itemId: id, actor: actor(who) });
  }

  /* ---------------- redirects e URLs ---------------- */

  @Get('redirects')
  async redirectsList(
    @Headers('x-site-id') siteHeader: HeaderValue,
    @Query('q') search?: string,
  ) {
    return {
      items: plain(
        (
          await rpc
            .redirects()
            .ListRedirects({ siteId: await siteIdFrom(siteHeader), search: search ?? '' })
        ).redirects,
      ),
    };
  }

  private redirectMessage(siteId: string, body: any, id?: string) {
    return {
      id: id ?? '',
      siteId,
      sourcePath: body.sourcePath,
      matchType: body.matchType ?? 'EXACT',
      targetKind: body.targetKind ?? 'URL',
      targetUrl: body.targetUrl ?? '',
      targetPageId: body.targetPageId ?? '',
      statusCode: body.statusCode ?? 301,
      preserveQuery: body.preserveQuery ?? true,
      priority: body.priority ?? 100,
      active: body.active ?? true,
    };
  }

  @Post('redirects')
  async createRedirect(
    @Headers('x-site-id') siteHeader: HeaderValue,
    @Body() body: any,
    @Headers('x-cms-actor') who: HeaderValue,
  ) {
    return plain(
      (
        await rpc.redirects().UpsertRedirect({
          redirect: this.redirectMessage(await siteIdFrom(siteHeader), body),
          actor: actor(who),
        })
      ).redirect,
    );
  }

  @Put('redirects/:id')
  async updateRedirect(
    @Headers('x-site-id') siteHeader: HeaderValue,
    @Param('id') id: string,
    @Body() body: any,
    @Headers('x-cms-actor') who: HeaderValue,
  ) {
    return plain(
      (
        await rpc.redirects().UpsertRedirect({
          redirect: this.redirectMessage(await siteIdFrom(siteHeader), body, id),
          actor: actor(who),
        })
      ).redirect,
    );
  }

  @Delete('redirects/:id')
  @HttpCode(204)
  async deleteRedirect(
    @Param('id') id: string,
    @Headers('x-cms-actor') who: HeaderValue,
  ) {
    await rpc.redirects().DeleteRedirect({ redirectId: id, actor: actor(who) });
  }

  @Post('redirects/test')
  async testUrl(
    @Headers('x-site-id') siteHeader: HeaderValue,
    @Body() body: { url: string },
  ) {
    return plain(
      await rpc
        .redirects()
        .TestUrl({ siteId: await siteIdFrom(siteHeader), url: body.url ?? '/' }),
    );
  }

  @Put('pages/:id/routes/:locale')
  async setRoute(
    @Param('id') id: string,
    @Param('locale') locale: string,
    @Body() body: any,
    @Headers('x-cms-actor') who: HeaderValue,
  ) {
    const response = await rpc.pages().SetPageRoute({
      pageId: id,
      route: { locale: locale === 'default' ? '' : locale, slug: body.slug ?? '' },
      createRedirectFromOldPath: body.createRedirect !== false,
      actor: actor(who),
    });
    return {
      ...(plain(response.page) as object),
      redirectId: response.redirectId || undefined,
    };
  }

  /* ---------------- prévia de blocos de plugins com backend ---------------- */

  @Post('blocks/render')
  async renderBlock(@Headers('x-site-id') siteHeader: HeaderValue, @Body() body: any) {
    const response = await rpc.plugins().RenderBlock({
      siteId: await siteIdFrom(siteHeader),
      blockType: body.blockType,
      props: toStruct(body.props ?? {}),
      data: toStruct({ value: body.data ?? null }),
      locale: body.locale ?? '',
    });
    return { html: response.html };
  }

  /* ---------------- coleções, fontes de dados ---------------- */

  @Get('collections')
  async collections(@Headers('x-site-id') siteHeader: HeaderValue) {
    return plain(
      (await rpc.collections().ListCollections({ siteId: await siteIdFrom(siteHeader) }))
        .collections,
    );
  }

  @Get('collections/:id')
  async collection(@Param('id') id: string) {
    return plain(
      (await rpc.collections().GetCollection({ collectionId: id })).collection,
    );
  }

  @Get('collections/:id/items')
  async items(
    @Headers('x-site-id') siteHeader: HeaderValue,
    @Param('id') id: string,
    @Query('q') search?: string,
    @Query('limit') limit?: string,
    @Query('cursor') cursor?: string,
  ) {
    const siteId = await siteIdFrom(siteHeader);
    const { collection } = await rpc.collections().GetCollection({ collectionId: id });
    const response = await rpc.items().QueryItems({
      siteId,
      collectionCode: collection.code,
      query: { search: search ?? '' },
      page: { limit: Number(limit) || 20, cursor: cursor ?? '' },
    });
    return {
      items: (response.items ?? []).map((item: any) => plain(item.data)),
      nextCursor: response.pageInfo?.nextCursor || undefined,
      total: Number(response.pageInfo?.totalEstimate ?? 0),
    };
  }

  @Get('data-sources')
  async dataSources(
    @Headers('x-site-id') siteHeader: HeaderValue,
    @Query('collectionId') collectionId?: string,
  ) {
    return plain(
      (
        await rpc.dataSources().ListDataSources({
          siteId: await siteIdFrom(siteHeader),
          collectionId: collectionId ?? '',
        })
      ).dataSources,
    );
  }

  @Post('data-sources/:id/preview')
  async preview(@Param('id') id: string, @Body() body: any) {
    const response = await rpc.dataSources().ResolveDataSource({
      dataSourceId: id,
      params: body?.params ?? {},
      useSampleParams: body?.useSampleParams ?? !body?.params,
    });
    return {
      ...(fromJsonBytes<object>(response.resultJson) ?? {}),
      fromCache: response.fromCache,
      stale: response.stale,
    };
  }

  /* ---------------- integrações ---------------- */

  @Get('connectors')
  async connectors() {
    return plain((await rpc.connectors().ListConnectors({})).connectors);
  }

  @Get('connections')
  async connections(@Headers('x-site-id') siteHeader: HeaderValue) {
    return plain(
      (await rpc.connections().ListConnections({ siteId: await siteIdFrom(siteHeader) }))
        .connections,
    );
  }

  @Post('connections/:id/test')
  async testConnection(@Param('id') id: string) {
    return plain(await rpc.connections().TestConnection({ connectionId: id }));
  }

  @Get('connections/:id/mappings/:entity')
  async mapping(@Param('id') id: string, @Param('entity') entity: string) {
    return plain(
      (
        await rpc
          .mappings()
          .GetMapping({ connectionId: id, entity, direction: 'INBOUND' })
      ).mapping,
    );
  }

  @Put('connections/:id/mappings/:entity')
  async saveMapping(
    @Param('id') id: string,
    @Param('entity') entity: string,
    @Body() body: any,
    @Headers('x-cms-actor') who: HeaderValue,
  ) {
    return plain(
      (
        await rpc.mappings().SaveMapping({
          mapping: {
            connectionId: id,
            entity,
            direction: body.direction ?? 'INBOUND',
            expression: toStruct(body.expression ?? {}),
          },
          actor: actor(who),
        })
      ).mapping,
    );
  }

  @Post('mappings/preview')
  async previewMapping(@Body() body: any) {
    return plain(
      await rpc.mappings().PreviewMapping({
        connectionId: '',
        entity: '',
        expression: toStruct(body.mapping?.expression ?? body.expression ?? {}),
        samplePayload: toStruct(body.samplePayload ?? {}),
      }),
    );
  }

  /* ---------------- mídia ---------------- */

  @Post('media/uploads')
  async upload(
    @Headers('x-site-id') siteHeader: HeaderValue,
    @Headers('x-cms-actor') who: HeaderValue,
    @Body() body: any,
  ) {
    return plain(
      await rpc.assets().CreateUpload({
        siteId: await siteIdFrom(siteHeader),
        folderId: body.folderId ?? '',
        filename: body.filename,
        mimeType: body.mimeType,
        sizeBytes: String(body.sizeBytes),
        checksumSha256: body.checksumSha256,
        actor: actor(who),
      }),
    );
  }

  @Post('media/uploads/:id/complete')
  async complete(@Param('id') id: string) {
    return plain((await rpc.assets().CompleteUpload({ assetId: id })).asset);
  }

  @Get('media/assets')
  async assets(
    @Headers('x-site-id') siteHeader: HeaderValue,
    @Query('q') search?: string,
    @Query('kind') kind?: string,
  ) {
    return {
      items: plain(
        (
          await rpc.assets().ListAssets({
            siteId: await siteIdFrom(siteHeader),
            search: search ?? '',
            kind: kind ?? '',
          })
        ).assets,
      ),
    };
  }

  @Delete('media/assets/:id')
  @HttpCode(204)
  async deleteAsset(@Param('id') id: string) {
    await rpc.assets().DeleteAsset({ assetId: id });
  }

  /* ---------------- relacionamento e métricas ---------------- */

  @Get('newsletter/subscribers')
  async subscribers(
    @Headers('x-site-id') siteHeader: HeaderValue,
    @Query('status') status?: string,
  ) {
    return {
      items: plain(
        (
          await rpc.newsletter().ListSubscribers({
            siteId: await siteIdFrom(siteHeader),
            status: status ?? '',
          })
        ).subscribers,
      ),
    };
  }

  @Get('metrics/overview')
  async overview(
    @Headers('x-site-id') siteHeader: HeaderValue,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return plain(
      (
        await rpc.metrics().GetOverview({
          siteId: await siteIdFrom(siteHeader),
          range: { from: from ?? '', to: to ?? '' },
        })
      ).overview,
    );
  }

  /* ---------------- plugins ---------------- */

  @Get('plugins/store')
  async store(@Query('category') category?: string, @Query('q') search?: string) {
    return plain(
      (
        await rpc.plugins().ListAvailablePlugins({
          siteId: '',
          category: category ?? '',
          search: search ?? '',
        })
      ).plugins,
    );
  }

  @Get('plugins/store/:pluginId')
  async storePlugin(@Param('pluginId') pluginId: string) {
    return plain(
      (await rpc.plugins().GetPluginPackage({ pluginId, version: '' })).plugin,
    );
  }

  @Get('plugins/installations')
  async installations(@Headers('x-site-id') siteHeader: HeaderValue) {
    return plain(
      (await rpc.plugins().ListInstallations({ siteId: await siteIdFrom(siteHeader) }))
        .installations,
    );
  }

  @Post('plugins/installations')
  @HttpCode(202)
  async install(
    @Headers('x-site-id') siteHeader: HeaderValue,
    @Headers('x-cms-actor') who: HeaderValue,
    @Body() body: any,
  ) {
    return plain(
      (
        await rpc.plugins().InstallPlugin(
          {
            siteId: await siteIdFrom(siteHeader),
            pluginId: body.pluginId,
            version: body.version ?? '',
            settings: toStruct(body.settings ?? {}),
            secrets: body.secrets ?? {},
            acceptedPermissions: body.acceptedPermissions ?? [],
            actor: actor(who),
            backendUrl: body.backendUrl ?? '',
          },
          { deadlineMs: 60_000 },
        )
      ).installation,
    );
  }

  @Get('plugins/installations/:id')
  async installation(
    @Headers('x-site-id') siteHeader: HeaderValue,
    @Param('id') id: string,
  ) {
    const all = (
      await rpc.plugins().ListInstallations({ siteId: await siteIdFrom(siteHeader) })
    ).installations as any[];
    return plain(all.find((installation) => installation.id === id) ?? null);
  }

  @Patch('plugins/installations/:id')
  async configure(
    @Param('id') id: string,
    @Body() body: any,
    @Headers('x-cms-actor') who: HeaderValue,
  ) {
    if (
      typeof body.enabled === 'boolean' &&
      !body.settings &&
      !body.secrets &&
      !body.backendUrl
    ) {
      return plain(
        (
          await rpc
            .plugins()
            .SetPluginEnabled({ installationId: id, enabled: body.enabled })
        ).installation,
      );
    }
    return plain(
      (
        await rpc.plugins().ConfigurePlugin(
          {
            installationId: id,
            settings: toStruct(body.settings ?? {}),
            secrets: body.secrets ?? {},
            actor: actor(who),
            backendUrl: body.backendUrl ?? '',
          },
          { deadlineMs: 30_000 },
        )
      ).installation,
    );
  }

  @Delete('plugins/installations/:id')
  @HttpCode(202)
  async uninstall(@Param('id') id: string, @Headers('x-cms-actor') who: HeaderValue) {
    await rpc
      .plugins()
      .UninstallPlugin(
        { installationId: id, keepData: true, actor: actor(who) },
        { deadlineMs: 60_000 },
      );
    return { status: 'UNINSTALLED' };
  }

  @Get('plugins/installations/:id/log')
  async log(@Param('id') id: string) {
    return plain((await rpc.plugins().GetInstallationLog({ installationId: id })).steps);
  }

  @Post('plugins/registry/sync')
  async syncRegistry() {
    return plain(await rpc.plugins().SyncRegistry({}, { deadlineMs: 60_000 }));
  }

  @Post('plugins/installations/:id/actions/:action')
  async pluginAction(
    @Param('id') id: string,
    @Param('action') action: string,
    @Body() body: any,
    @Headers('x-cms-actor') who: HeaderValue,
  ) {
    const response = await rpc.plugins().InvokePluginAction(
      {
        installationId: id,
        action,
        input: toStruct(body?.input ?? {}),
        actor: actor(who),
      },
      { deadlineMs: 15_000 },
    );
    return { output: plain(response.output) };
  }
}
