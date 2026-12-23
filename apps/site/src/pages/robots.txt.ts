import type { APIRoute } from 'astro';
import { proxy, publicHost } from '@/lib/bff';

export const GET: APIRoute = ({ request, url }) =>
  proxy(
    request,
    `/site/v1/robots.txt?host=${encodeURIComponent(publicHost(request, url))}`,
    publicHost(request, url),
  );
