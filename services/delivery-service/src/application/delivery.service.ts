import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import {
  cached,
  env,
  fromJsonBytes,
  fromStruct,
  grpcClient,
  GrpcStatus,
  isGrpcError,
  toJsonBytes,
  toStruct,
} from '@cms/service-kit';

const content = {
  sites: () =>
    grpcClient('cms.content.v1.SiteService', 'CONTENT_GRPC_URL', 'localhost:50051'),
  snapshots: () =>
    grpcClient('cms.content.v1.SnapshotService', 'CONTENT_GRPC_URL', 'localhost:50051'),
  redirects: () =>
    grpcClient('cms.content.v1.RedirectService', 'CONTENT_GRPC_URL', 'localhost:50051'),
  blockTypes: () =>
    grpcClient('cms.content.v1.BlockTypeService', 'CONTENT_GRPC_URL', 'localhost:50051'),
};
const dataSources = () =>
  grpcClient('cms.catalog.v1.DataSourceService', 'CATALOG_GRPC_URL', 'localhost:50052');
const plugins = () =>
  grpcClient('cms.plugin.v1.PluginStoreService', 'PLUGIN_GRPC_URL', 'localhost:50057');

interface Node {
  id: string;
  type: string;
  props: Record<string, unknown>;
  dataSourceId?: string | null;
  slot?: string;
  children?: Node[];
  data?: unknown;
  html?: string;
  hidden?: boolean;
  fragment?: unknown;
}
interface Snapshot {
  title: string;
  seo: Record<string, unknown>;
  pageType?: string;
  tree: Node[];
}
interface Fragment {
  code: string;
  tree: Node[];
  layoutCss: string;
  placement: { slot?: string; scope?: string; prefixes?: string[] };
}
interface HydrationContext {
  siteId: string;
  locale: string;
  params: Record<string, string>;
  isPattern: boolean;
  backendTypes: Set<string>;
}

/**
 * Monta a resposta de uma URL: redirects, rota (content-service), fragmentos do layout
 * (cabeçalho/rodapé), fontes de dados dos blocos em paralelo (catalog-service) e HTML de
 * blocos de plugins com backend
 * (plugin-service). Devolve o snapshot pronto para o Astro renderizar. Não tem banco:
 * tudo vem por gRPC.
 */
@Injectable()
export class DeliveryService {
  private readonly log = new Logger(DeliveryService.name);

  async site(host: string) {
    const { value } = await cached(
      `delivery:site:${host}`,
      30,
      async () => (await content.sites().ResolveSiteByHost({ hostname: host })).site,
    );
    return value as { id: string; defaultLocale: string; name: string };
  }

  /** Tipos de bloco cujo HTML vem do backend de um plugin (rendererKey "backend:..."). */
  private async backendTypes(siteId: string) {
    const { value } = await cached(`delivery:backend-types:${siteId}`, 30, async () =>
      (
        (await content.blockTypes().ListBlockTypes({ siteId })).blockTypes as {
          code: string;
          rendererKey: string;
        }[]
      )
        .filter((blockType) => blockType.rendererKey.startsWith('backend:'))
        .map((blockType) => blockType.code),
    );
    return new Set(value as string[]);
  }

  private async fragments(
    siteId: string,
    locale: string,
    path: string,
  ): Promise<{ header?: Fragment; footer?: Fragment; byCode: Map<string, Fragment> }> {
    let rows: {
      code: string;
      snapshotJson: Buffer;
      layoutCss: string;
      placement: unknown;
    }[] = [];
    try {
      rows = (await content.snapshots().ListPublishedFragments({ siteId, locale }))
        .fragments;
    } catch (error) {
      this.log.warn(
        'Fragmentos indisponíveis: ' +
          (isGrpcError(error) ? error.details : (error as Error).message),
      );
    }
    const byCode = new Map<string, Fragment>();
    for (const row of rows) {
      const snapshot = fromJsonBytes<{ tree: Node[] }>(row.snapshotJson);
      byCode.set(row.code, {
        code: row.code,
        tree: snapshot?.tree ?? [],
        layoutCss: row.layoutCss,
        placement: fromStruct(row.placement as never) as Fragment['placement'],
      });
    }
    const pick = (slot: string) =>
      [...byCode.values()]
        .filter((fragment) => fragment.placement?.slot === slot)
        .find(
          (fragment) =>
            fragment.placement.scope !== 'PREFIX' ||
            (fragment.placement.prefixes ?? []).some(
              (prefix) => path === prefix || path.startsWith(prefix + '/'),
            ),
        );
    return { header: pick('header'), footer: pick('footer'), byCode };
  }

  /**
   * CSS do tema em uso. Se falhar, a página sai com os valores padrão do site em vez de
   * sair do ar.
   */
  private async themeCss(siteId: string): Promise<string> {
    try {
      return (await content.snapshots().GetPublishedTheme({ siteId })).css;
    } catch (error) {
      this.log.warn(
        'Tema indisponível: ' +
          (isGrpcError(error) ? error.details : (error as Error).message),
      );
      return '';
    }
  }

  /**
   * Resolve dados e HTML de backend de uma árvore (página ou fragmento), em paralelo.
   * Devolve o primeiro item SINGLE (para SEO de páginas de item) e o status que a página
   * deve ter.
   */
  private async hydrate(
    tree: Node[],
    context: HydrationContext,
    byCode?: Map<string, Fragment>,
  ) {
    let status = 200;
    let primaryItem: Record<string, unknown> | null = null;
    const tasks: Promise<void>[] = [];
    const visit = (nodes: Node[]) => {
      for (const node of nodes) {
        if (node.type === 'FRAGMENT_REF' && byCode) {
          const referenced = byCode.get(String(node.props?.fragmentCode ?? ''));
          if (referenced) {
            node.fragment = { code: referenced.code, tree: referenced.tree };
            visit(referenced.tree);
          }
        }
        if (node.dataSourceId) {
          tasks.push(
            (async () => {
              try {
                // blocos de lista podem definir quantos itens mostrar
                const limit = Number(node.props?.pageSize) || 0;
                const resolved = await dataSources().ResolveDataSource(
                  {
                    dataSourceId: node.dataSourceId,
                    locale: context.locale,
                    params: context.params,
                    page: { limit, cursor: '' },
                  },
                  { deadlineMs: 7000 },
                );
                const result =
                  fromJsonBytes<Record<string, unknown>>(resolved.resultJson) ?? {};
                if ('item' in result) {
                  node.data = result.item ?? null;
                  // /cursos/:slug sem o item → 404
                  if (context.isPattern && result.item == null)
                    status = result.error ? 503 : 404;
                  if (context.isPattern && result.item)
                    primaryItem ??= result.item as Record<string, unknown>;
                } else if (result.hidden) {
                  node.data = null;
                  node.hidden = true;
                  if (context.isPattern) status = 503;
                } else node.data = result;
              } catch (error) {
                this.log.warn(
                  `Fonte ${node.dataSourceId}: ` +
                    (isGrpcError(error) ? error.details : (error as Error).message),
                );
                node.data = null;
                if (context.isPattern) status = 503;
              }
            })(),
          );
        }
        if (node.children) visit(node.children);
      }
    };
    visit(tree);
    await Promise.all(tasks);
    // HTML do backend depois dos dados: o backend recebe também o resultado da fonte, se
    // houver
    const backend: Promise<void>[] = [];
    const visitBackend = (nodes: Node[]) => {
      for (const node of nodes) {
        if (context.backendTypes.has(node.type) && !node.hidden) {
          backend.push(
            (async () => {
              try {
                const rendered = await plugins().RenderBlock(
                  {
                    siteId: context.siteId,
                    blockType: node.type,
                    props: toStruct(node.props),
                    data: toStruct({ value: node.data ?? null }),
                    locale: context.locale,
                  },
                  { deadlineMs: 3000 },
                );
                node.html = rendered.html;
              } catch (error) {
                this.log.warn(
                  `Bloco ${node.type}: ` +
                    (isGrpcError(error) ? error.details : (error as Error).message),
                );
                node.html = '';
              }
            })(),
          );
        }
        if (node.children) visitBackend(node.children);
        if (node.fragment) visitBackend((node.fragment as { tree: Node[] }).tree);
      }
    };
    visitBackend(tree);
    await Promise.all(backend);
    return { status, primaryItem: primaryItem as Record<string, unknown> | null };
  }

  private prune(nodes: Node[]): Node[] {
    return nodes
      .filter((node) => !node.hidden)
      .map((node) => ({
        ...node,
        children: node.children ? this.prune(node.children) : [],
      }));
  }

  async resolveRoute(input: {
    host: string;
    path: string;
    localeHint?: string;
    query: Record<string, string>;
  }) {
    const site = await this.site(input.host);
    const path = input.path || '/';
    const queryString = new URLSearchParams(input.query ?? {}).toString();
    const redirect = await content
      .redirects()
      .MatchRedirect({ siteId: site.id, path, queryString })
      .catch((error: unknown) => {
        this.log.warn(
          'Redirects indisponíveis: ' +
            (isGrpcError(error) ? error.details : (error as Error).message),
        );
        return { found: false };
      });
    if (redirect.found) {
      if (redirect.statusCode === 410)
        return {
          kind: 'page' as const,
          page: await this.errorPage(site, site.defaultLocale, path, 410),
        };
      return {
        kind: 'redirect' as const,
        redirect: { location: redirect.location, statusCode: redirect.statusCode },
      };
    }

    const match = await content
      .snapshots()
      .MatchRoute({ siteId: site.id, path, localeHint: input.localeHint ?? '' });
    if (!match.found)
      return {
        kind: 'page' as const,
        page: await this.errorPage(site, match.locale, path, 404),
      };

    const snapshot = fromJsonBytes<Snapshot>(match.snapshotJson)!;
    const params: Record<string, string> = {};
    for (const [key, value] of Object.entries(match.routeParams ?? {}))
      params[`route.${key}`] = String(value);
    for (const [key, value] of Object.entries(input.query ?? {}))
      params[`query.${key}`] = String(value);
    const [fragments, backendTypes, themeCss] = await Promise.all([
      this.fragments(site.id, match.locale, path),
      this.backendTypes(site.id),
      this.themeCss(site.id),
    ]);
    const context: HydrationContext = {
      siteId: site.id,
      locale: match.locale,
      params,
      isPattern: !!match.isPattern,
      backendTypes,
    };
    const layoutTrees = [fragments.header, fragments.footer].filter(
      Boolean,
    ) as Fragment[];
    const [main] = await Promise.all([
      this.hydrate(snapshot.tree, context, fragments.byCode),
      ...layoutTrees.map((layoutFragment) =>
        this.hydrate(layoutFragment.tree, { ...context, isPattern: false }),
      ),
    ]);
    if (main.status !== 200)
      return {
        kind: 'page' as const,
        page: await this.errorPage(site, match.locale, path, main.status),
      };

    // SEO de páginas de item: título e descrição vêm do item quando a página não define
    // os seus
    const seo = { ...snapshot.seo };
    const item = main.primaryItem;
    if (item) {
      seo.title = String(item.title ?? item.name ?? seo.title ?? '');
      if (item.summary || item.description)
        seo.description = String(item.summary ?? item.description).slice(0, 300);
      if (item.imageUrl) seo.image = item.imageUrl;
    }
    const usedFragments = new Set([
      ...layoutTrees.map((layoutFragment) => layoutFragment.code),
      ...this.refCodes(snapshot.tree),
    ]);
    const fragmentCss = [...usedFragments]
      .map((code) => fragments.byCode.get(code)?.layoutCss ?? '')
      .join('\n');
    const body = {
      title: (item?.title as string) ?? snapshot.title,
      seo,
      pageType: snapshot.pageType,
      tree: this.prune(snapshot.tree),
      fragments: {
        header: fragments.header && {
          code: fragments.header.code,
          tree: this.prune(fragments.header.tree),
        },
        footer: fragments.footer && {
          code: fragments.footer.code,
          tree: this.prune(fragments.footer.tree),
        },
      },
    };
    const json = toJsonBytes(body);
    const layoutCss = `${match.layoutCss}\n${fragmentCss}`.trim();
    return {
      kind: 'page' as const,
      page: {
        statusCode: 200,
        pageId: match.pageId,
        versionId: match.versionId,
        locale: match.locale,
        snapshotJson: json,
        layoutCss,
        layoutCssHash:
          'sha256-' + createHash('sha256').update(layoutCss).digest('base64'),
        themeCssUrl: '',
        themeCss,
        routeParams: match.routeParams ?? {},
        cacheControl: 'public, max-age=30, stale-while-revalidate=300',
        cacheTags: [`site:${site.id}`, `page:${match.pageId}`],
        etag:
          '"' +
          createHash('sha1')
            .update(json)
            .update(layoutCss)
            .update(themeCss)
            .digest('hex') +
          '"',
        seoJson: toJsonBytes(seo),
        alternatesJson: toJsonBytes([]),
      },
    };
  }

  private refCodes(nodes: Node[]): string[] {
    return nodes.flatMap((node) => [
      ...(node.type === 'FRAGMENT_REF' ? [String(node.props?.fragmentCode ?? '')] : []),
      ...this.refCodes(node.children ?? []),
    ]);
  }

  /** 404/410/503 com o cabeçalho e o rodapé do site. */
  private async errorPage(
    site: { id: string; name: string },
    locale: string,
    path: string,
    status: number,
  ) {
    const [fragments, themeCss] = await Promise.all([
      this.fragments(site.id, locale, path).catch(() => ({
        header: undefined,
        footer: undefined,
        byCode: new Map<string, Fragment>(),
      })),
      this.themeCss(site.id),
    ]);
    const title =
      status === 404
        ? 'Página não encontrada'
        : status === 410
          ? 'Conteúdo removido'
          : 'Conteúdo indisponível';
    const body = {
      title,
      seo: { robots: 'noindex,follow' },
      tree: [],
      fragments: {
        header: fragments.header && {
          code: fragments.header.code,
          tree: fragments.header.tree,
        },
        footer: fragments.footer && {
          code: fragments.footer.code,
          tree: fragments.footer.tree,
        },
      },
    };
    const layoutCss = [fragments.header, fragments.footer]
      .map((layoutFragment) => layoutFragment?.layoutCss ?? '')
      .join('\n');
    return {
      statusCode: status,
      pageId: '',
      versionId: '',
      locale,
      snapshotJson: toJsonBytes(body),
      layoutCss,
      layoutCssHash: '',
      themeCssUrl: '',
      themeCss,
      routeParams: {},
      cacheControl: 'public, max-age=10',
      cacheTags: [`site:${site.id}`],
      etag: '',
      seoJson: toJsonBytes(body.seo),
      alternatesJson: toJsonBytes([]),
    };
  }

  async resolveDataSource(input: {
    dataSourceId: string;
    locale?: string;
    params: Record<string, string>;
    limit?: number;
    cursor?: string;
  }) {
    const resolved = await dataSources().ResolveDataSource({
      dataSourceId: input.dataSourceId,
      locale: input.locale ?? '',
      params: input.params,
      page: { limit: input.limit ?? 0, cursor: input.cursor ?? '' },
    });
    return {
      resultJson: resolved.resultJson,
      fromCache: resolved.fromCache,
      stale: resolved.stale,
    };
  }

  private baseUrl(host: string) {
    return (process.env.SITE_PUBLIC_URL || `https://${host}`).replace(/\/$/, '');
  }

  async sitemap(host: string) {
    const site = await this.site(host);
    const { paths } = await content.snapshots().ListPublishedPaths({ siteId: site.id });
    const base = this.baseUrl(host);
    const escapeHtml = (text: string) =>
      text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const urls = (paths ?? []).map(
      (entry: { path: string; lastPublishedAt?: { seconds: string } }) => {
        const seconds = entry.lastPublishedAt?.seconds;
        const lastModified = seconds
          ? `<lastmod>${new Date(Number(seconds) * 1000).toISOString()}</lastmod>`
          : '';
        return `<url><loc>${escapeHtml(base + entry.path)}</loc>${lastModified}</url>`;
      },
    );
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`;
  }

  robots(host: string) {
    const allow = env('ROBOTS_ALLOW', 'true') === 'true';
    return (
      `User-agent: *\n${allow ? 'Allow: /' : 'Disallow: /'}\nSitemap: ` +
      this.baseUrl(host) +
      '/sitemap.xml\n'
    );
  }

  static isNotFound(error: unknown) {
    return isGrpcError(error) && error.code === GrpcStatus.NOT_FOUND;
  }
}
