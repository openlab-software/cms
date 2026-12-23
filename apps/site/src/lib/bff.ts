/** Cliente do BFF usado no servidor do Astro. */
export const BFF_URL = (process.env.BFF_URL ?? 'http://localhost:8080').replace(/\/$/, '');

export interface BlockNodeData { id: string; type: string; props: Record<string, unknown>; data?: unknown; html?: string; fragment?: { code: string; tree: BlockNodeData[] }; children?: BlockNodeData[] }
export interface RouteResult {
  kind: 'PAGE' | 'REDIRECT';
  redirect?: { location: string; statusCode: number };
  page?: {
    statusCode: number; pageId: string; versionId: string; locale: string; layoutCss: string; layoutCssHash: string;
    routeParams: Record<string, string>; cacheControl: string; etag: string;
    seo: { title?: string; description?: string; robots?: string; image?: string } | null;
    snapshot: {
      title: string; pageType?: string; tree: BlockNodeData[];
      fragments?: { header?: { code: string; tree: BlockNodeData[] }; footer?: { code: string; tree: BlockNodeData[] } };
    };
  };
}

export async function resolveRoute(url: URL, host: string): Promise<RouteResult> {
  const qs = new URLSearchParams(url.searchParams);
  qs.set('host', host);
  qs.set('path', url.pathname);
  const res = await fetch(`${BFF_URL}/site/v1/route?${qs}`, { headers: { 'x-forwarded-host': host }, signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`BFF respondeu ${res.status}`);
  return res.json() as Promise<RouteResult>;
}

/** Repassa a chamada ao BFF preservando método, corpo e host público. */
export async function proxy(request: Request, path: string, host: string) {
  const init: RequestInit = {
    method: request.method,
    headers: { 'content-type': request.headers.get('content-type') ?? 'application/json', 'x-forwarded-host': host },
    body: ['GET', 'HEAD'].includes(request.method) ? undefined : await request.text(),
    signal: AbortSignal.timeout(10_000),
  };
  const res = await fetch(`${BFF_URL}${path}`, init);
  return new Response(res.status === 204 ? null : await res.text(), {
    status: res.status, headers: { 'content-type': res.headers.get('content-type') ?? 'application/json' },
  });
}

export const publicHost = (request: Request, url: URL) =>
  (request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? url.host).split(',')[0].trim();
