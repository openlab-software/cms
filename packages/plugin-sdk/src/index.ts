/**
 * @cms/plugin-sdk — contrato entre o core do CMS e os plugins (pluginApiVersion 1).
 *
 * Um plugin é um pacote com:
 *  - plugin.json (validado por plugin-manifest.schema.json): identidade, permissões,
 *    configurações
 *    e contribuições;
 *  - arquivos referenciados pelo manifesto (JSON Schemas, mapeamentos, árvores de
 *    template);
 *  - componentes React dos blocos (lado do site e do canvas) e, opcionalmente, páginas do
 *    admin;
 *  - opcionalmente, um backend próprio que implementa cms.plugin.v1.PluginRuntimeService
 *    (gRPC).
 *
 * O core nunca importa código de servidor de plugin: contribuições declarativas são
 * aplicadas pelo plugin-service nos serviços donos; código de servidor, quando existe,
 * roda em container
 * próprio.
 */
import type { ComponentType } from 'react';

export const PLUGIN_API_VERSION = 1 as const;

type ContentResource = 'blockTypes' | 'templates' | 'pages' | 'fragments' | 'menus';

export type Permission =
  | `content.${ContentResource}:${'read' | 'write'}`
  | `catalog.${'collections' | 'items' | 'dataSources'}:${'read' | 'write'}`
  | `integration.${'connections' | 'mappings' | 'subscriptions'}:${'read' | 'write'}`
  | `media.assets:${'read' | 'write'}`
  | `events:${'subscribe' | 'emit'}`
  | `network:${string}`
  | 'admin.pages:write'
  | 'admin.actions:write'
  | 'site.actions:write'
  | 'backend:render';

export type HydrateMode = 'none' | 'visible' | 'idle' | 'load';

export interface PluginManifest {
  pluginApiVersion: typeof PLUGIN_API_VERSION;
  id: string;
  version: string;
  coreCompat: string;
  name: string;
  summary: string;
  description?: string;
  category:
    | 'CONTENT'
    | 'DATA'
    | 'COMMERCE'
    | 'MARKETING'
    | 'ANALYTICS'
    | 'INTEGRATION'
    | 'UTILITY';
  publisher: string;
  icon?: string;
  /** Cor, cor do que vai sobre ela e logo (SVG), usados no painel. */
  brand?: { color: string; ink: string; logo: string };
  permissions: Permission[];
  settings?: {
    schema?: Record<string, unknown>;
    secrets?: { key: string; title: string; required?: boolean }[];
  };
  contributes: {
    connections?: ConnectionContribution[];
    collections?: CollectionContribution[];
    dataSources?: DataSourceContribution[];
    blockTypes?: BlockTypeContribution[];
    pageTemplates?: PageTemplateContribution[];
    adminPages?: AdminPageContribution[];
    eventSubscriptions?: { key: string; eventTypes: string[]; action: string }[];
    actions?: ActionContribution[];
  };
  /**
   * Serviço próprio do plugin (qualquer linguagem) que implementa
   * cms.plugin.v1.PluginRuntimeService.
   */
  backend?: { protocol: 'grpc'; defaultUrl?: string; image?: string; timeoutMs?: number };
}

export interface ConnectionContribution {
  key: string;
  connector: string;
  name: string;
  config: Record<string, unknown>;
  secretRefs?: Record<string, string>;
  mappings?: { entity: string; direction: 'INBOUND' | 'OUTBOUND'; file: string }[];
  initialMode?: 'SIMULATION' | 'ACTIVE';
}
export interface CollectionContribution {
  key: string;
  code: string;
  name: string;
  sourceKind: 'INTERNAL' | 'EXTERNAL' | 'MIRRORED';
  connection?: string;
  externalEntity?: string;
  itemSchema: string;
  cacheTtlSeconds?: number;
  detailRoutePattern?: string;
}
export interface DataSourceContribution {
  key: string;
  name: string;
  collection: string;
  kind: 'QUERY' | 'MANUAL' | 'CONTEXTUAL' | 'NEARBY';
  resultShape?: 'LIST' | 'SINGLE';
  query: Record<string, unknown>;
  params?: {
    name: string;
    source: 'QUERY_STRING' | 'ROUTE_PARAM' | 'GEO_IP' | 'PAGE_CONTEXT' | 'FIXED';
    sourceKey?: string;
    defaultValue?: string;
    sampleValue?: string;
  }[];
}
export interface BlockTypeContribution {
  key: string;
  code: string;
  name: string;
  category: 'LAYOUT' | 'MEDIA' | 'CONTENT' | 'DATA' | 'FORM' | 'NAV';
  icon?: string;
  isContainer?: boolean;
  supportsDataSource?: boolean;
  propsSchema: string;
  rendererKey: string;
  /**
   * component = React no build do site; backend = HTML do backend do plugin (sanitizado
   * pelo core).
   */
  renderer?: 'component' | 'backend';
  hydrate?: HydrateMode;
  component?: string;
  defaultDataSource?: string;
}
export interface PageTemplateContribution {
  key: string;
  code: string;
  name: string;
  pageType?: string;
  tree: string;
  createPage?: { title: string; path: string; isPattern?: boolean };
}
export interface ActionContribution {
  key: string;
  label: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
  confirm?: string;
  /** Papel mínimo no painel; sem ele, só Administrador. */
  role?: 'EDITOR' | 'PUBLISHER' | 'ADMIN';
  /** Consulta já aberta no painel do plugin; a saída é ActionTable. */
  view?: boolean;
  /** Aparece como botão em cada linha dessa consulta. */
  rowOf?: string;
  /** Visitantes do site podem chamar; exige inputSchema. */
  public?: boolean;
  /** Itens publicados que o core entrega ao backend em `__items`. */
  lookup?: { collection: string; field: string };
}
/** Saída que o painel mostra como tabela; `id` identifica a linha para as ações rowOf. */
export interface ActionTable {
  columns: string[];
  items: Record<string, unknown>[];
}

/* ---------- protocolo do backend (HandleAction / HandleEvent) ---------- */

/**
 * HandleAction com action = 'render-block': o backend devolve { html } (o core sanitiza).
 */
export interface RenderBlockInput {
  blockType: string;
  props: Record<string, unknown>;
  data?: unknown;
  locale: string;
  siteId: string;
}
export interface RenderBlockOutput {
  html: string;
}
/** HandleEvent: CloudEvent 1.0; data = payload do evento + { action } da assinatura. */
export interface PluginCloudEvent<T = Record<string, unknown>> {
  specversion: '1.0';
  id: string;
  source: string;
  type: string;
  time: string;
  subject?: string;
  data: T & { action: string };
}

export interface AdminPageContribution {
  key: string;
  title: string;
  route: string;
  menuArea?: string;
  module: string;
}

/* ---------------- lado do site/canvas: componentes de bloco ---------------- */

export interface RenderContext {
  siteId: string;
  locale: string;
  mode: 'site' | 'canvas' | 'preview';
  routeParams: Record<string, string>;
}

export interface BlockRenderProps<Props, Data = unknown> {
  id: string;
  props: Props;
  /** Resultado da fonte de dados já resolvido no servidor (primeira página). */
  data?: Data;
  slots?: Record<string, unknown>;
  ctx: RenderContext;
}

/** O que o pacote do plugin exporta para o build do site e do admin. */
export interface PluginBlockModule<Props = unknown, Data = unknown> {
  rendererKey: string;
  component: ComponentType<BlockRenderProps<Props, Data>>;
}

export function defineBlock<Props, Data = unknown>(
  blockModule: PluginBlockModule<Props, Data>,
): PluginBlockModule<Props, Data> {
  return blockModule;
}

/* ---------------- lado do admin: páginas de plugin ---------------- */

/**
 * API do core disponível para páginas de admin de plugins (escopo limitado às permissões
 * aceitas).
 */
export interface PluginHostApi {
  pluginId: string;
  installationId: string;
  siteId: string;
  /** Chama o BFF; o core recusa rotas fora das permissões do plugin. */
  request<T>(
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    path: string,
    body?: unknown,
  ): Promise<T>;
  notify(message: string, kind?: 'info' | 'success' | 'error'): void;
  navigate(route: string): void;
  getSettings<T = Record<string, unknown>>(): Promise<T>;
}

export interface PluginAdminPageModule {
  default: ComponentType<{ host: PluginHostApi }>;
}
