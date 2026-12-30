import type { Placement, ThemeTokens } from '@cms/layout-engine';
import { currentSiteId, useSession } from './session';

/**
 * Cliente do BFF (/admin/v1), sempre na mesma origem do painel: a sessão é um cookie
 * que o JavaScript não lê. Contrato: packages/contracts/openapi/bff.openapi.yaml.
 */
const BASE = '/api';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly title: string,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T = unknown>(
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<T> {
  const siteId = currentSiteId();
  const response = await fetch(`${BASE}/admin/v1${path}`, {
    method: init.method ?? 'GET',
    headers: {
      ...(init.body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(siteId ? { 'x-site-id': siteId } : {}),
      // sem este cabeçalho o BFF recusa: outra página não consegue mandá-lo
      'x-cms-client': 'admin',
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  const data = text ? JSON.parse(text) : undefined;
  if (response.status === 401) useSession.setState({ expired: true });
  if (!response.ok)
    throw new ApiError(
      response.status,
      data?.title ?? 'Erro',
      data?.detail ?? response.statusText,
    );
  return data as T;
}

/* ---------- tipos usados nas telas ---------- */
export interface VersionSummary {
  id: string;
  kind?: string;
  itemId?: string;
  versionNumber: number;
  status: string;
  rowVersion: number;
  publishedAt?: string | null;
  publishAt?: string | null;
  changeNote?: string;
  createdBy?: string;
  createdAt?: string;
}
export interface PageRoute {
  locale: string;
  slug: string;
  fullPath: string;
  isPattern: boolean;
  enabled: boolean;
}
export interface Page {
  id: string;
  title?: string;
  pageType: string;
  active: boolean;
  routes: PageRoute[];
  publishedVersion: VersionSummary | null;
  draftVersion: VersionSummary | null;
}
export interface BlockLayout {
  colStart?: number | null;
  colSpan?: number | null;
  /** Presente quando o bloco tem a largura do conteúdo: o lado em que ele fica. */
  justifySelf?: string | null;
  order?: number | null;
  visible?: boolean | null;
}
export interface BlockNode {
  id: string;
  type: string;
  name?: string | null;
  props: Record<string, unknown>;
  dataSourceId?: string | null;
  locked?: boolean;
  hidden?: boolean;
  layout?: Record<string, BlockLayout>;
  children?: BlockNode[];
}
export interface PageDocument {
  tree: BlockNode[];
  locales: Record<
    string,
    { title: string; metaTitle?: string | null; metaDescription?: string | null }
  >;
  translations: Record<string, Record<string, Record<string, unknown>>>;
  tokens?: ThemeTokens;
}
export interface Version {
  summary: VersionSummary;
  document: PageDocument;
}
export interface JsonSchema {
  type?: string;
  title?: string;
  'x-ui'?: {
    label?: string;
    widget?: string;
    help?: string;
    labels?: Record<string, string>;
    advanced?: boolean;
    /** Em listas de itens: o nome de um item, em "Adicionar …". */
    itemLabel?: string;
    /** Só aparece quando este outro campo está preenchido. */
    showWhen?: string;
    order?: number;
    /** Só vale na instalação: já entrou nas páginas e nos blocos criados. */
    installOnly?: boolean;
    /** Valores comuns, oferecidos a um clique. */
    suggestions?: (string | number)[];
  };
  enum?: unknown[];
  default?: unknown;
  format?: string;
  minimum?: number;
  maximum?: number;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
  examples?: unknown[];
}
export interface BlockType {
  code: string;
  name: string;
  category: string;
  icon?: string;
  rendererKey: string;
  isContainer: boolean;
  propsSchema: JsonSchema;
  defaultProps: Record<string, unknown>;
  supportsDataSource: boolean;
  pluginId: string;
  enabledForSite: boolean;
}
export interface DataSource {
  id: string;
  name: string;
  collectionId: string;
  kind: string;
  resultShape: string;
  params: { name: string; source: string; sourceKey: string; sampleValue: string }[];
}
export interface Collection {
  id: string;
  code: string;
  name: string;
  sourceKind: string;
  detailRoutePattern: string;
  pluginId: string;
  itemSchema: JsonSchema;
}
export interface Brand {
  color: string;
  ink: string;
  logo: string;
}
export interface PluginPackage {
  id: string;
  version: string;
  name: string;
  summary: string;
  category: string;
  publisher: string;
  source: string;
  manifest: Record<string, any>;
} // eslint-disable-line @typescript-eslint/no-explicit-any
export interface Installation {
  id: string;
  pluginId: string;
  version: string;
  status: string;
  settings: Record<string, unknown>;
  grantedPermissions: string[];
  lastError: string;
  installedAt: string;
  backendUrl: string;
  backendStatus: string;
}
export interface Connection {
  id: string;
  name: string;
  connectorId: string;
  mode: string;
  health: string;
  lastError: string;
  allowedHosts: string[];
  config: Record<string, unknown>;
}
export interface Asset {
  id: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  kind: string;
  url: string;
}
export interface Fragment {
  id: string;
  code: string;
  name: string;
  attributes: { placement?: Placement };
  publishedVersion: VersionSummary | null;
  draftVersion: VersionSummary | null;
  rowVersion: number;
}
export interface Theme {
  id: string;
  name: string;
  attributes: {
    isDefault: boolean;
    publishedTokens: ThemeTokens | null;
    draftTokens: ThemeTokens | null;
  };
  publishedVersion: VersionSummary | null;
  draftVersion: VersionSummary | null;
  rowVersion: number;
}
export interface Redirect {
  id: string;
  sourcePath: string;
  matchType: string;
  targetKind: string;
  targetUrl: string;
  targetPageId: string;
  statusCode: number;
  preserveQuery: boolean;
  priority: number;
  active: boolean;
  hitCount: number;
}
export interface ReviewEntry {
  id: string;
  kind: string;
  author: string;
  body: string;
  blockId: string;
  createdAt: string;
}
export interface Workflow {
  requireApproval: boolean;
  allowSelfApproval: boolean;
  approvers: string[];
}
