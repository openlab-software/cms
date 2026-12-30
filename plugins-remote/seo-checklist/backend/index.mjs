// Checklist de SEO: abre a página publicada como um visitante e anota o que falta.
import { request } from 'node:http';

const INTERNAL = new URL(process.env.SITE_INTERNAL_URL ?? 'http://localhost:4321');
const PUBLIC = new URL(process.env.SITE_PUBLIC_URL ?? 'http://localhost:4321');
const MAXIMUM_BYTES = 3 * 1024 * 1024;

/** Só caminhos do próprio site: endereço de rede fixo, sem seguir redirecionamento. */
const fetchPage = (path) =>
  new Promise((resolve, reject) => {
    const call = request(
      {
        host: INTERNAL.hostname,
        port: INTERNAL.port || 80,
        path: encodeURI(decodeURI(path)),
        // o site escolhe o conteúdo pelo endereço público
        headers: { host: PUBLIC.host, 'x-forwarded-host': PUBLIC.host },
        timeout: 7000,
      },
      (response) => {
        const chunks = [];
        let size = 0;
        response.on('data', (chunk) => {
          size += chunk.length;
          if (size > MAXIMUM_BYTES) call.destroy(new Error('página grande demais'));
          else chunks.push(chunk);
        });
        response.on('error', reject);
        response.on('end', () =>
          resolve({
            status: response.statusCode,
            html: Buffer.concat(chunks).toString('utf8'),
          }),
        );
      },
    );
    call.on('timeout', () => call.destroy(new Error('a página demorou demais')));
    call.on('error', reject);
    call.end();
  });

const attribute = (tag, name) =>
  new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i')
    .exec(tag)
    ?.slice(2)
    .find(Boolean);
const plain = (html) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export function problemsOf(html) {
  const page = html.replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, '');
  const title = plain(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(page)?.[1] ?? '');
  const metas = page.match(/<meta\b[^>]*>/gi) ?? [];
  const metaOf = (name) =>
    attribute(metas.find((tag) => attribute(tag, 'name') === name) ?? '', 'content') ??
    '';
  const description = metaOf('description');
  const mainTitles = (page.match(/<h1\b/gi) ?? []).length;
  // alt="" é a forma certa de marcar imagem decorativa; o problema é não ter o atributo
  const images = (page.match(/<img\b[^>]*>/gi) ?? []).filter(
    (tag) => !/\salt(\s|=|\/|>)/i.test(tag),
  ).length;
  const main = /<main\b[^>]*>([\s\S]*?)<\/main>/i.exec(page)?.[1] ?? page;
  const words = plain(main).split(' ').filter(Boolean).length;
  return [
    !title && 'Sem título',
    title.length > 60 && `Título com ${title.length} letras (ideal: até 60)`,
    !description && 'Sem descrição para os buscadores',
    description.length > 160 &&
      `Descrição com ${description.length} letras (ideal: até 160)`,
    mainTitles === 0 && 'Sem título principal (H1)',
    mainTitles > 1 && `${mainTitles} títulos principais (H1); use um só`,
    images > 0 && `${images} imagem(ns) sem texto alternativo`,
    words < 100 && `Pouco texto (${words} palavras)`,
    /noindex/i.test(metaOf('robots')) && 'Escondida dos buscadores (noindex)',
  ].filter(Boolean);
}

async function check({ state, tools }, path) {
  let problems;
  try {
    const { status, html } = await fetchPage(path);
    problems = status === 200 ? problemsOf(html) : [`A página respondeu ${status}`];
  } catch (error) {
    problems = [`Não foi possível abrir: ${error.message}`];
  }
  state.reports = {
    ...state.reports,
    [path]: { at: tools.localNow(), problems },
  };
  return problems;
}

export default {
  async event(call) {
    const { data } = call.event;
    const { path } = data;
    if (data.action === 'forget') delete call.state.reports?.[path];
    // endereço com parâmetro (/blog/:slug) não é uma página que se abra
    else if (path && !path.includes(':')) await check(call, path);
  },
  actions: {
    async 'check-page'(call) {
      const path = call.tools.text(call.input.path, 500);
      if (!/^\/(?![/\\])[^\s\\]*$/.test(path))
        call.tools.fail('Informe o endereço a partir da barra. Ex.: /sobre');
      const problems = await check(call, path);
      return {
        message: `${path}: ${problems.length ? problems.join('; ') : 'tudo certo'}`,
      };
    },
    'list-reports': ({ state }) => ({
      columns: ['Página', 'Conferida em', 'O que falta'],
      items: Object.entries(state.reports ?? {})
        .sort(([, left], [, right]) => right.at.localeCompare(left.at))
        .slice(0, 200)
        .map(([path, { at, problems }]) => ({
          id: path,
          Página: path,
          'Conferida em': at.replace('T', ' '),
          'O que falta': problems.join('; ') || 'Tudo certo',
        })),
    }),
  },
};
