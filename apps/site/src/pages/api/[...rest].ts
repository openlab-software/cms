import type { APIRoute } from 'astro';
import { proxy, publicHost } from '@/lib/bff';

// Mesma origem para o navegador: /api/* → BFF /site/v1/* (ações de plugins, collect e
// dados das ilhas).
const ALLOWED =
  /^(plugins\/[a-z][a-z0-9.-]*\/actions\/[a-z][a-z0-9-]*|collect|data-sources\/[0-9a-f-]{36})$/;

export const ALL: APIRoute = async ({ request, params, url, clientAddress }) => {
  const rest = params.rest ?? '';
  if (!ALLOWED.test(rest)) return new Response('Not found', { status: 404 });
  return proxy(
    request,
    `/site/v1/${rest}${url.search}`,
    publicHost(request, url),
    clientAddress,
  );
};
