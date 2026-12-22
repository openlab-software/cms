// API de cursos de exemplo, no formato de plugins/courses/docs/courses-api.openapi.yaml.
// Serve para testar o MVP sem a API real. Sem dependências: só Node.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

const PUBLIC_URL = (process.env.PUBLIC_URL || `http://localhost:${process.env.PORT || 4010}`).replace(/\/$/, '');
// imagens locais (/images/<slug>.svg) viram URLs absolutas que o navegador alcança
const courses = JSON.parse(readFileSync(new URL('./courses.json', import.meta.url), 'utf8'))
  .map((c) => ({ ...c, imageUrl: c.imageUrl?.startsWith('/') ? PUBLIC_URL + c.imageUrl : c.imageUrl }));
const COLORS = ['#0b5fff', '#0f9d7a', '#c2410c', '#7c3aed', '#be123c'];
const esc = (s) => String(s).replace(/[<&>"]/g, (ch) => ({ '<': '&lt;', '&': '&amp;', '>': '&gt;', '"': '&quot;' })[ch]);
function placeholder(slug) {
  const c = courses.find((x) => x.slug === slug);
  const i = Math.max(0, courses.indexOf(c)) % COLORS.length;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450"><rect width="800" height="450" fill="${COLORS[i]}"/>`
    + `<circle cx="680" cy="80" r="160" fill="#fff" opacity=".12"/><circle cx="120" cy="420" r="120" fill="#fff" opacity=".1"/>`
    + `<text x="48" y="390" font-family="system-ui,sans-serif" font-size="40" font-weight="700" fill="#fff">${esc(c?.title ?? slug)}</text></svg>`;
}
const API_KEY = process.env.API_KEY || '';
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const send = (res, status, body) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
};

createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/health') return send(res, 200, { status: 'ok' });
  const img = /^\/images\/([a-z0-9-]+)\.svg$/.exec(url.pathname);
  if (img) {
    res.writeHead(200, { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=3600' });
    return res.end(placeholder(img[1]));
  }
  if (API_KEY && req.headers['x-api-key'] !== API_KEY) return send(res, 401, { error: 'unauthorized' });
  if (req.method !== 'GET') return send(res, 405, { error: 'method not allowed' });

  if (url.pathname === '/courses') {
    const q = norm(url.searchParams.get('q'));
    const modality = url.searchParams.get('modality');
    const level = url.searchParams.get('level');
    const city = norm(url.searchParams.get('city'));
    const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get('pageSize')) || 12));
    const filtered = courses.filter((c) =>
      (!q || norm(`${c.title} ${c.summary}`).includes(q)) && (!modality || c.modality === modality) && (!level || c.level === level)
      && (!city || (c.offerings ?? []).some((o) => norm(o.city) === city)));
    return send(res, 200, { items: filtered.slice((page - 1) * pageSize, page * pageSize), total: filtered.length, page, pageSize });
  }
  const m = /^\/courses\/([^/]+)$/.exec(url.pathname);
  if (m) {
    const c = courses.find((x) => x.slug === decodeURIComponent(m[1]) || String(x.id) === m[1]);
    return c ? send(res, 200, c) : send(res, 404, { error: 'not found' });
  }
  send(res, 404, { error: 'not found' });
}).listen(Number(process.env.PORT || 4010), () => console.log(`mock-courses-api em :${process.env.PORT || 4010}`));
