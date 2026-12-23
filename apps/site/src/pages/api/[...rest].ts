import type { APIRoute } from 'astro';
import { proxy, publicHost } from '@/lib/bff';

// Mesma origem para o navegador: /api/* → BFF /site/v1/* (newsletter, collect, fontes de
// dados das ilhas).
const ALLOWED =
  /^(newsletter\/(subscriptions|confirmations)|collect|data-sources\/[0-9a-f-]{36})$/;

export const ALL: APIRoute = async ({ request, params, url }) => {
  const rest = params.rest ?? '';
  if (!ALLOWED.test(rest)) return new Response('Not found', { status: 404 });
  return proxy(request, `/site/v1/${rest}${url.search}`, publicHost(request, url));
};
