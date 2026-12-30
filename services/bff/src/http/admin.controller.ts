import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  fromJsonBytes,
  fromStruct,
  toStruct,
  toTimestamp,
  toValue,
} from '@cms/service-kit';
import { Access, hasRole, requireRole, siteId } from '#infra/access.js';
import { rpc } from '#infra/grpc.js';
import { plain } from '#infra/plain.js';
import type { Role } from '#infra/roles.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
const kindOf = (kind: string) => `CONTENT_KIND_${(kind ?? '').toUpperCase()}`;
const ref = (kind: string, versionId: string) => ({ kind: kindOf(kind), versionId });

/** Escrever e pedir revisão é de Editor; decidir o que vai ao ar é de Publicador. */
const transitionRole = (body?: { action?: string }) =>
  ['SUBMIT', 'WITHDRAW', 'RESTORE'].includes(body?.action ?? '') ? 'EDITOR' : 'PUBLISHER';

async function requireRoleForPage(pageId: string) {
  const { page } = await rpc.pages().GetPage({ pageId });
  if (page.publishedVersion) requireRole('PUBLISHER');
}
async function requireRoleForItem(kind: string, itemId: string) {
  const { item } = await rpc.contentItems().GetItem({ kind: kindOf(kind), itemId });
  if (item.publishedVersion) requireRole('PUBLISHER');
}

interface PluginAction {
  key: string;
  public?: boolean;
  role?: Role;
}
/** Ação sem papel no manifesto é de Administrador. */
const mayRun = ({ role = 'ADMIN' }: PluginAction) => hasRole(role);
interface PanelManifest {
  name: string;
  summary: string;
  description?: string;
  category: string;
  brand?: { color: string; ink: string; logo: string };
  contributes?: {
    actions?: PluginAction[];
    blockTypes?: { name: string }[];
    pageTemplates?: {
      createPage?: { title: string; path: string; isPattern?: boolean };
    }[];
  };
}
async function manifestOf(pluginId: string, version: string) {
  const { plugin } = await rpc.plugins().GetPluginPackage({ pluginId, version });
  return fromStruct(plugin.manifest) as unknown as PanelManifest;
}
/** Páginas que a instalação criou, com o endereço escolhido nas configurações. */
const pagesOf = (manifest: PanelManifest, settings: Record<string, unknown>) =>
  (manifest.contributes?.pageTemplates ?? []).flatMap(({ createPage }) => {
    if (!createPage || createPage.isPattern) return [];
    const path = createPage.path.replace(
      /\{\{\s*settings\.(\w+)\s*\}\}/g,
      (_match, key: string) => String(settings[key] ?? ''),
    );
    return [{ title: createPage.title, path }];
  });

/** Coleções internas: o rascunho é de Editor; o que está no ar, de Publicador. */
async function currentItem(collectionId: string, itemId: string) {
  const { collection } = await rpc.collections().GetCollection({ collectionId });
  const { item } = await rpc.items().GetItem({
    siteId: siteId(),
    collectionCode: collection.code,
    itemId,
    includeDrafts: true,
  });
  if (item.status === 'PUBLISHED') requireRole('PUBLISHER');
}
async function saveItem(collectionId: string, body: ItemBody, itemId = '') {
  if (body.status === 'PUBLISHED') requireRole('PUBLISHER');
  const { item } = await rpc.items().UpsertItem({
    item: {
      id: itemId,
      collectionId,
      slug: body.slug ?? '',
      data: toStruct(body.data ?? {}),
      status: body.status ?? '',
    },
  });
  return plain(item.data);
}
interface ItemBody {
  slug?: string;
  data?: Record<string, unknown>;
  status?: string;
}

/**
 * API REST do painel administrativo (contrato em
 * packages/contracts/openapi/bff.openapi.yaml).
 * Cada rota diz o papel mínimo; o que já está no ar só muda com o papel de Publicador.
 */
@Controller('admin/v1')
export class AdminController {
  /* ---------------- site e blocos ---------------- */

  @Get('site')
  @Access('VIEWER')
  async site() {
    const site = { siteId: siteId() };
    const [siteResponse, localesResponse] = await Promise.all([
      rpc.sites().GetSite(site),
      rpc.sites().ListSiteLocales(site),
    ]);
    return {
      ...(plain(siteResponse.site) as object),
      locales: plain(localesResponse.locales),
    };
  }

  @Get('block-types')
  @Access('VIEWER')
  async blockTypes() {
    return plain(
      (await rpc.blockTypes().ListBlockTypes({ siteId: siteId() })).blockTypes,
    );
  }

  /* ---------------- páginas ---------------- */

  @Get('pages')
  @Access('VIEWER')
  async pages(@Query('q') search?: string, @Query('limit') limit?: string) {
    const response = await rpc.pages().ListPages({
      siteId: siteId(),
      search: search ?? '',
      page: { limit: Number(limit) || 100 },
    });
    return {
      items: plain(response.pages),
      nextCursor: response.pageInfo?.nextCursor || undefined,
    };
  }

  @Post('pages')
  @Access('EDITOR')
  async createPage(@Body() body: any) {
    const response = await rpc.pages().CreatePage({
      siteId: siteId(),
      parentPageId: body.parentPageId ?? '',
      pageType: body.pageType ?? 'INSTITUTIONAL',
      templateId: body.templateId ?? '',
      title: body.title,
      locale: body.locale ?? '',
      slug: body.slug ?? '',
      copyFromPageId: body.copyFromPageId ?? '',
    });
    return {
      ...(plain(response.page) as object),
      draftVersionId: response.draftVersionId,
    };
  }

  @Get('pages/:id')
  @Access('VIEWER')
  async page(@Param('id') id: string) {
    return plain((await rpc.pages().GetPage({ pageId: id })).page);
  }

  @Delete('pages/:id')
  @Access('EDITOR')
  @HttpCode(204)
  async deletePage(@Param('id') id: string) {
    await requireRoleForPage(id);
    await rpc.pages().DeletePage({ pageId: id });
  }

  @Put('pages/:id/active')
  @Access('EDITOR')
  async active(@Param('id') id: string, @Body() body: { active: boolean }) {
    await requireRoleForPage(id);
    return plain(
      (await rpc.pages().SetPageActive({ pageId: id, active: !!body.active })).page,
    );
  }

  /* ---------------- versionamento (padrão único) ---------------- */

  @Get('items/:kind/:itemId/versions')
  @Access('VIEWER')
  async versions(@Param('kind') kind: string, @Param('itemId') itemId: string) {
    return {
      items: plain(
        (await rpc.publishing().ListVersions({ kind: kindOf(kind), itemId })).versions,
      ),
    };
  }

  @Post('items/:kind/:itemId/drafts')
  @Access('EDITOR')
  async createDraft(
    @Param('kind') kind: string,
    @Param('itemId') itemId: string,
    @Body() body: any,
  ) {
    return plain(
      (
        await rpc.publishing().CreateDraft({
          kind: kindOf(kind),
          itemId,
          basedOnVersionId: body?.basedOnVersionId ?? '',
        })
      ).version,
    );
  }

  @Post('items/:kind/:itemId/unpublish')
  @Access('PUBLISHER')
  @HttpCode(204)
  async unpublish(@Param('kind') kind: string, @Param('itemId') itemId: string) {
    await rpc.publishing().Unpublish({ kind: kindOf(kind), itemId });
  }

  @Get('versions/:kind/:versionId')
  @Access('VIEWER')
  async version(@Param('kind') kind: string, @Param('versionId') versionId: string) {
    return plain(
      (await rpc.publishing().GetVersion({ ref: ref(kind, versionId) })).version,
    );
  }

  @Patch('versions/:kind/:versionId')
  @Access('EDITOR')
  async patchDraft(
    @Param('kind') kind: string,
    @Param('versionId') versionId: string,
    @Body() body: any,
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
      }),
    );
  }

  @Delete('versions/:kind/:versionId')
  @Access('EDITOR')
  @HttpCode(204)
  async discard(@Param('kind') kind: string, @Param('versionId') versionId: string) {
    await rpc.publishing().DiscardDraft({ ref: ref(kind, versionId) });
  }

  @Get('versions/:kind/:versionId/validation')
  @Access('VIEWER')
  async validation(@Param('kind') kind: string, @Param('versionId') versionId: string) {
    return plain(
      (await rpc.publishing().ValidateVersion({ ref: ref(kind, versionId) })).issues,
    );
  }

  @Post('versions/:kind/:versionId/transitions')
  @Access(transitionRole)
  async transition(
    @Param('kind') kind: string,
    @Param('versionId') versionId: string,
    @Body() body: any,
  ) {
    const versionRef = ref(kind, versionId);
    const publishing = rpc.publishing();
    switch (body.action) {
      case 'PUBLISH':
        return plain(
          await publishing.Publish({
            ref: versionRef,
            changeNote: body.changeNote ?? '',
            emergency: !!body.emergency,
            emergencyReason: body.emergencyReason ?? '',
          }),
        );
      case 'SUBMIT':
        return {
          version: plain(
            (
              await publishing.SubmitForReview({
                ref: versionRef,
                changeNote: body.changeNote ?? '',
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
              })
            ).version,
          ),
        };
      }
      case 'CANCEL_SCHEDULE':
        return {
          version: plain((await publishing.CancelSchedule({ ref: versionRef })).version),
        };
      case 'RESTORE':
        return {
          version: plain((await publishing.RestoreVersion({ ref: versionRef })).draft),
        };
      default:
        throw new BadRequestException(`Ação desconhecida: ${body.action}`);
    }
  }

  @Get('versions/:kind/:versionId/comments')
  @Access('VIEWER')
  async comments(@Param('kind') kind: string, @Param('versionId') versionId: string) {
    return plain(
      (await rpc.publishing().ListReviewComments({ ref: ref(kind, versionId) })).entries,
    );
  }

  @Post('versions/:kind/:versionId/comments')
  @Access('EDITOR')
  async addComment(
    @Param('kind') kind: string,
    @Param('versionId') versionId: string,
    @Body() body: any,
  ) {
    return plain(
      (
        await rpc.publishing().AddReviewComment({
          ref: ref(kind, versionId),
          blockId: body.blockId ?? '',
          body: body.body ?? '',
        })
      ).entry,
    );
  }

  @Get('reviews')
  @Access('VIEWER')
  async reviews() {
    return plain((await rpc.publishing().ListReviewQueue({ siteId: siteId() })).items);
  }

  @Get('workflows/:kind')
  @Access('VIEWER')
  async workflow(@Param('kind') kind: string) {
    return plain(
      (await rpc.workflows().GetWorkflow({ siteId: siteId(), kind: kindOf(kind) }))
        .workflow,
    );
  }

  @Put('workflows/:kind')
  @Access('ADMIN')
  async saveWorkflow(@Param('kind') kind: string, @Body() body: any) {
    return plain(
      (
        await rpc.workflows().UpsertWorkflow({
          siteId: siteId(),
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
  @Access('VIEWER')
  async contentItems(@Param('kind') kind: string) {
    return {
      items: plain(
        (await rpc.contentItems().ListItems({ siteId: siteId(), kind: kindOf(kind) }))
          .items,
      ),
    };
  }

  @Post('content/:kind')
  @Access('EDITOR')
  async createItem(@Param('kind') kind: string, @Body() body: any) {
    const response = await rpc.contentItems().CreateItem({
      siteId: siteId(),
      kind: kindOf(kind),
      code: body.code ?? '',
      name: body.name ?? '',
      attributes: toStruct(body.attributes ?? {}),
    });
    return {
      ...(plain(response.item) as object),
      draftVersionId: response.draftVersionId,
    };
  }

  @Get('content/:kind/:id')
  @Access('VIEWER')
  async item(@Param('kind') kind: string, @Param('id') id: string) {
    return plain(
      (await rpc.contentItems().GetItem({ kind: kindOf(kind), itemId: id })).item,
    );
  }

  @Patch('content/:kind/:id')
  @Access('EDITOR')
  async updateItem(
    @Param('kind') kind: string,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    // o tema em uso é escolhido por aqui, e vale na hora
    if (body.attributes && kind === 'theme') requireRole('PUBLISHER');
    await requireRoleForItem(kind, id);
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
        })
      ).item,
    );
  }

  @Delete('content/:kind/:id')
  @Access('EDITOR')
  @HttpCode(204)
  async deleteItem(@Param('kind') kind: string, @Param('id') id: string) {
    await requireRoleForItem(kind, id);
    await rpc.contentItems().DeleteItem({ kind: kindOf(kind), itemId: id });
  }

  /* ---------------- redirects e URLs ---------------- */

  @Get('redirects')
  @Access('VIEWER')
  async redirectsList(@Query('q') search?: string) {
    return {
      items: plain(
        (await rpc.redirects().ListRedirects({ siteId: siteId(), search: search ?? '' }))
          .redirects,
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
  @Access('PUBLISHER')
  async createRedirect(@Body() body: any) {
    return plain(
      (
        await rpc.redirects().UpsertRedirect({
          redirect: this.redirectMessage(siteId(), body),
        })
      ).redirect,
    );
  }

  @Put('redirects/:id')
  @Access('PUBLISHER')
  async updateRedirect(@Param('id') id: string, @Body() body: any) {
    return plain(
      (
        await rpc.redirects().UpsertRedirect({
          redirect: this.redirectMessage(siteId(), body, id),
        })
      ).redirect,
    );
  }

  @Delete('redirects/:id')
  @Access('PUBLISHER')
  @HttpCode(204)
  async deleteRedirect(@Param('id') id: string) {
    await rpc.redirects().DeleteRedirect({ redirectId: id });
  }

  @Post('redirects/test')
  @Access('VIEWER')
  async testUrl(@Body() body: { url: string }) {
    return plain(
      await rpc.redirects().TestUrl({ siteId: siteId(), url: body.url ?? '/' }),
    );
  }

  @Put('pages/:id/routes/:locale')
  @Access('EDITOR')
  async setRoute(
    @Param('id') id: string,
    @Param('locale') locale: string,
    @Body() body: any,
  ) {
    await requireRoleForPage(id);
    const response = await rpc.pages().SetPageRoute({
      pageId: id,
      route: { locale: locale === 'default' ? '' : locale, slug: body.slug ?? '' },
      createRedirectFromOldPath: body.createRedirect !== false,
    });
    return {
      ...(plain(response.page) as object),
      redirectId: response.redirectId || undefined,
    };
  }

  /* ---------------- prévia de blocos de plugins com backend ---------------- */

  @Post('blocks/render')
  @Access('VIEWER')
  async renderBlock(@Body() body: any) {
    const response = await rpc.plugins().RenderBlock({
      siteId: siteId(),
      blockType: body.blockType,
      props: toStruct(body.props ?? {}),
      data: toStruct({ value: body.data ?? null }),
      locale: body.locale ?? '',
    });
    return { html: response.html };
  }

  /* ---------------- coleções, fontes de dados ---------------- */

  @Get('collections')
  @Access('VIEWER')
  async collections() {
    return plain(
      (await rpc.collections().ListCollections({ siteId: siteId() })).collections,
    );
  }

  @Get('collections/:id')
  @Access('VIEWER')
  async collection(@Param('id') id: string) {
    return plain(
      (await rpc.collections().GetCollection({ collectionId: id })).collection,
    );
  }

  @Get('collections/:id/items')
  @Access('VIEWER')
  async items(
    @Param('id') id: string,
    @Query('q') search?: string,
    @Query('limit') limit?: string,
    @Query('cursor') cursor?: string,
  ) {
    const { collection } = await rpc.collections().GetCollection({ collectionId: id });
    const response = await rpc.items().QueryItems({
      siteId: siteId(),
      collectionCode: collection.code,
      query: { search: search ?? '' },
      page: { limit: Number(limit) || 20, cursor: cursor ?? '' },
      includeDrafts: true,
    });
    return {
      items: (response.items ?? []).map((item: any) => plain(item.data)),
      nextCursor: response.pageInfo?.nextCursor || undefined,
      total: Number(response.pageInfo?.totalEstimate ?? 0),
    };
  }

  @Post('collections/:id/items')
  @Access('EDITOR')
  async createCollectionItem(@Param('id') id: string, @Body() body: ItemBody) {
    return saveItem(id, body);
  }

  @Put('collections/:id/items/:itemId')
  @Access('EDITOR')
  async updateCollectionItem(
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() body: ItemBody,
  ) {
    await currentItem(id, itemId);
    return saveItem(id, body, itemId);
  }

  @Delete('collections/:id/items/:itemId')
  @Access('EDITOR')
  @HttpCode(204)
  async deleteCollectionItem(@Param('id') id: string, @Param('itemId') itemId: string) {
    await currentItem(id, itemId);
    await rpc.items().DeleteItem({ itemId });
  }

  @Get('data-sources')
  @Access('VIEWER')
  async dataSources(@Query('collectionId') collectionId?: string) {
    return plain(
      (
        await rpc.dataSources().ListDataSources({
          siteId: siteId(),
          collectionId: collectionId ?? '',
        })
      ).dataSources,
    );
  }

  @Post('data-sources/:id/preview')
  @Access('VIEWER')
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
  @Access('ADMIN')
  async connectors() {
    return plain((await rpc.connectors().ListConnectors({})).connectors);
  }

  @Get('connections')
  @Access('ADMIN')
  async connections() {
    return plain(
      (await rpc.connections().ListConnections({ siteId: siteId() })).connections,
    );
  }

  @Post('connections/:id/test')
  @Access('ADMIN')
  async testConnection(@Param('id') id: string) {
    return plain(await rpc.connections().TestConnection({ connectionId: id }));
  }

  @Get('connections/:id/mappings/:entity')
  @Access('ADMIN')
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
  @Access('ADMIN')
  async saveMapping(
    @Param('id') id: string,
    @Param('entity') entity: string,
    @Body() body: any,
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
        })
      ).mapping,
    );
  }

  @Post('mappings/preview')
  @Access('ADMIN')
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
  @Access('EDITOR')
  async upload(@Body() body: any) {
    return plain(
      await rpc.assets().CreateUpload({
        siteId: siteId(),
        folderId: body.folderId ?? '',
        filename: body.filename,
        mimeType: body.mimeType,
        sizeBytes: String(body.sizeBytes),
        checksumSha256: body.checksumSha256,
      }),
    );
  }

  @Post('media/uploads/:id/complete')
  @Access('EDITOR')
  async complete(@Param('id') id: string) {
    return plain((await rpc.assets().CompleteUpload({ assetId: id })).asset);
  }

  @Get('media/assets')
  @Access('VIEWER')
  async assets(@Query('q') search?: string, @Query('kind') kind?: string) {
    return {
      items: plain(
        (
          await rpc.assets().ListAssets({
            siteId: siteId(),
            search: search ?? '',
            kind: kind ?? '',
          })
        ).assets,
      ),
    };
  }

  @Delete('media/assets/:id')
  @Access('PUBLISHER')
  @HttpCode(204)
  async deleteAsset(@Param('id') id: string) {
    await rpc.assets().DeleteAsset({ assetId: id });
  }

  /* ---------------- relacionamento e métricas ---------------- */

  @Get('metrics/overview')
  @Access('VIEWER')
  async overview(@Query('from') from?: string, @Query('to') to?: string) {
    return plain(
      (
        await rpc.metrics().GetOverview({
          siteId: siteId(),
          range: { from: from ?? '', to: to ?? '' },
        })
      ).overview,
    );
  }

  /* ---------------- plugins ---------------- */

  @Get('plugins/store')
  @Access('ADMIN')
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
  @Access('ADMIN')
  async storePlugin(@Param('pluginId') pluginId: string) {
    return plain(
      (await rpc.plugins().GetPluginPackage({ pluginId, version: '' })).plugin,
    );
  }

  @Get('plugins/installations')
  @Access('ADMIN')
  async installations() {
    return plain(
      (await rpc.plugins().ListInstallations({ siteId: siteId() })).installations,
    );
  }

  @Post('plugins/installations')
  @Access('ADMIN')
  @HttpCode(202)
  async install(@Body() body: any) {
    return plain(
      (
        await rpc.plugins().InstallPlugin(
          {
            siteId: siteId(),
            pluginId: body.pluginId,
            version: body.version ?? '',
            settings: toStruct(body.settings ?? {}),
            secrets: body.secrets ?? {},
            acceptedPermissions: body.acceptedPermissions ?? [],
            backendUrl: body.backendUrl ?? '',
          },
          { deadlineMs: 60_000 },
        )
      ).installation,
    );
  }

  @Get('plugins/installations/:id')
  @Access('ADMIN')
  async installation(@Param('id') id: string) {
    const all = (await rpc.plugins().ListInstallations({ siteId: siteId() }))
      .installations as any[];
    return plain(all.find((installation) => installation.id === id) ?? null);
  }

  @Patch('plugins/installations/:id')
  @Access('ADMIN')
  async configure(@Param('id') id: string, @Body() body: any) {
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
            backendUrl: body.backendUrl ?? '',
          },
          { deadlineMs: 30_000 },
        )
      ).installation,
    );
  }

  @Delete('plugins/installations/:id')
  @Access('ADMIN')
  @HttpCode(202)
  async uninstall(@Param('id') id: string) {
    await rpc
      .plugins()
      .UninstallPlugin({ installationId: id, keepData: true }, { deadlineMs: 60_000 });
    return { status: 'UNINSTALLED' };
  }

  @Get('plugins/installations/:id/log')
  @Access('ADMIN')
  async log(@Param('id') id: string) {
    return plain((await rpc.plugins().GetInstallationLog({ installationId: id })).steps);
  }

  @Post('plugins/registry/sync')
  @Access('ADMIN')
  async syncRegistry() {
    return plain(await rpc.plugins().SyncRegistry({}, { deadlineMs: 60_000 }));
  }

  /** Plugins ativos no painel: cada pessoa recebe só as ações do papel dela. */
  @Get('plugins/panels')
  @Access('VIEWER')
  async panels() {
    const [{ installations }, { plugins }] = await Promise.all([
      rpc.plugins().ListInstallations({ siteId: siteId() }),
      rpc.plugins().ListAvailablePlugins({ siteId: '', category: '', search: '' }),
    ]);
    // a identidade é a da versão mais nova, mesmo que a instalada seja anterior a ela
    const brands = new Map(
      (plugins as any[]).flatMap(({ id, manifest }) => {
        const { brand } = fromStruct(manifest) as unknown as PanelManifest;
        return brand ? [[id as string, brand] as const] : [];
      }),
    );
    return Promise.all(
      (installations as any[])
        .filter(({ status }) => status === 'ACTIVE')
        .map(async ({ id, pluginId, version, settings }) => {
          const manifest = await manifestOf(pluginId, version);
          const { name, summary, description, category, contributes } = manifest;
          return {
            id,
            pluginId,
            name,
            summary,
            description,
            category,
            brand: brands.get(pluginId) ?? manifest.brand,
            blocks: (contributes?.blockTypes ?? []).map((block) => block.name),
            pages: pagesOf(manifest, fromStruct(settings)),
            actions: (contributes?.actions ?? []).filter(
              (action) => !action.public && mayRun(action),
            ),
          };
        }),
    );
  }

  @Post('plugins/installations/:id/actions/:action')
  @Access('EDITOR')
  async pluginAction(
    @Param('id') id: string,
    @Param('action') action: string,
    @Body() body: any,
  ) {
    const { installations } = await rpc.plugins().ListInstallations({ siteId: siteId() });
    const installation = (installations as any[]).find((item) => item.id === id);
    if (!installation) throw new NotFoundException('Plugin não instalado neste site');
    const { contributes } = await manifestOf(installation.pluginId, installation.version);
    requireRole(contributes?.actions?.find(({ key }) => key === action)?.role ?? 'ADMIN');
    const response = await rpc.plugins().InvokePluginAction(
      {
        installationId: id,
        action,
        input: toStruct(body?.input ?? {}),
      },
      { deadlineMs: 15_000 },
    );
    return { output: plain(response.output) };
  }
}
