// API de cursos de exemplo, no formato de plugins/courses/docs/courses-api.openapi.yaml.
// Serve para testar o CMS sem a API real. Sem dependências: só Node.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

const PUBLIC_URL = (
  process.env.PUBLIC_URL || `http://localhost:${process.env.PORT || 4010}`
).replace(/\/$/, '');
// imagens locais (/images/<slug>.svg) viram URLs absolutas que o navegador alcança
const courses = JSON.parse(
  readFileSync(new URL('./courses.json', import.meta.url), 'utf8'),
).map((course) => ({
  ...course,
  imageUrl: course.imageUrl?.startsWith('/')
    ? PUBLIC_URL + course.imageUrl
    : course.imageUrl,
}));
const COLORS = ['#0b5fff', '#0f9d7a', '#c2410c', '#7c3aed', '#be123c'];
const escapeHtml = (text) =>
  String(text).replace(
    /[<&>"]/g,
    (character) => ({ '<': '&lt;', '&': '&amp;', '>': '&gt;', '"': '&quot;' })[character],
  );
function placeholder(slug) {
  const course = courses.find((candidate) => candidate.slug === slug);
  const colorIndex = Math.max(0, courses.indexOf(course)) % COLORS.length;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450"><rect width="800" height="450" fill="${COLORS[colorIndex]}"/>` +
    '<circle cx="680" cy="80" r="160" fill="#fff" opacity=".12"/><circle cx="120" ' +
    'cy="420" ' +
    'r="120" fill="#fff" opacity=".1"/>' +
    '<text x="48" y="390" font-family="system-ui,sans-serif" font-size="40" ' +
    'font-weight="700" ' +
    `fill="#fff">${escapeHtml(course?.title ?? slug)}</text></svg>`
  );
}
const API_KEY = process.env.API_KEY || '';
const normalize = (text) =>
  String(text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

const send = (response, status, body) => {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(body));
};

createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost');
  if (url.pathname === '/health') return send(response, 200, { status: 'ok' });
  const imageMatch = /^\/images\/([a-z0-9-]+)\.svg$/.exec(url.pathname);
  if (imageMatch) {
    response.writeHead(200, {
      'content-type': 'image/svg+xml',
      'cache-control': 'public, max-age=3600',
    });
    return response.end(placeholder(imageMatch[1]));
  }
  if (API_KEY && request.headers['x-api-key'] !== API_KEY)
    return send(response, 401, { error: 'unauthorized' });
  if (request.method !== 'GET')
    return send(response, 405, { error: 'method not allowed' });

  if (url.pathname === '/courses') {
    const search = normalize(url.searchParams.get('q'));
    const modality = url.searchParams.get('modality');
    const level = url.searchParams.get('level');
    const city = normalize(url.searchParams.get('city'));
    const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
    const pageSize = Math.min(
      100,
      Math.max(1, Number(url.searchParams.get('pageSize')) || 12),
    );
    const filtered = courses.filter(
      (course) =>
        (!search || normalize(`${course.title} ${course.summary}`).includes(search)) &&
        (!modality || course.modality === modality) &&
        (!level || course.level === level) &&
        (!city ||
          (course.offerings ?? []).some((offering) => normalize(offering.city) === city)),
    );
    return send(response, 200, {
      items: filtered.slice((page - 1) * pageSize, page * pageSize),
      total: filtered.length,
      page,
      pageSize,
    });
  }
  const detailMatch = /^\/courses\/([^/]+)$/.exec(url.pathname);
  if (detailMatch) {
    const course = courses.find(
      (candidate) =>
        candidate.slug === decodeURIComponent(detailMatch[1]) ||
        String(candidate.id) === detailMatch[1],
    );
    return course
      ? send(response, 200, course)
      : send(response, 404, { error: 'not found' });
  }
  send(response, 404, { error: 'not found' });
}).listen(Number(process.env.PORT || 4010), () =>
  console.log(`mock-courses-api em :${process.env.PORT || 4010}`),
);
