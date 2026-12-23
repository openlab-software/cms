// Backend do plugin "Mural de novidades" (cms.updates).
// Implementa cms.plugin.v1.PluginRuntimeService — o contrato que qualquer backend de
// plugin segue, em qualquer linguagem.
// Estado em arquivo JSON por instalação (DATA_DIR); em produção, use o banco que
// preferir.
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
  renameSync,
} from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';

const here = dirname(fileURLToPath(import.meta.url));
const PROTO_ROOT =
  process.env.PROTO_ROOT ?? resolve(here, '../../../packages/contracts/proto');
const MANIFEST = JSON.parse(
  readFileSync(
    process.env.MANIFEST_PATH ?? resolve(here, '../package/plugin.json'),
    'utf8',
  ),
);
const DATA_DIRECTORY = process.env.DATA_DIR ?? resolve(here, '.data');
const PORT = Number(process.env.PORT ?? 50070);
mkdirSync(DATA_DIRECTORY, { recursive: true });

/* ---------- Struct do protobuf <-> objeto ---------- */
const toValue = (value) =>
  value === null || value === undefined
    ? { nullValue: 'NULL_VALUE' }
    : typeof value === 'number'
      ? { numberValue: value }
      : typeof value === 'string'
        ? { stringValue: value }
        : typeof value === 'boolean'
          ? { boolValue: value }
          : Array.isArray(value)
            ? { listValue: { values: value.map(toValue) } }
            : { structValue: toStruct(value) };
const toStruct = (record) => ({
  fields: Object.fromEntries(
    Object.entries(record ?? {})
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => [key, toValue(value)]),
  ),
});
const fromValue = (value) => {
  if (!value) return null;
  switch (value.kind ?? Object.keys(value).find((key) => key.endsWith('Value'))) {
    case 'numberValue':
      return value.numberValue;
    case 'stringValue':
      return value.stringValue;
    case 'boolValue':
      return value.boolValue;
    case 'structValue':
      return fromStruct(value.structValue);
    case 'listValue':
      return (value.listValue?.values ?? []).map(fromValue);
    default:
      return null;
  }
};
const fromStruct = (struct) =>
  Object.fromEntries(
    Object.entries(struct?.fields ?? {}).map(([key, value]) => [key, fromValue(value)]),
  );

/* ---------- estado ---------- */
const file = (id) => join(DATA_DIRECTORY, `${id.replace(/[^a-zA-Z0-9-]/g, '')}.json`);
const load = (id) =>
  existsSync(file(id))
    ? JSON.parse(readFileSync(file(id), 'utf8'))
    : { settings: {}, notices: [], publications: [], seen: [] };
const save = (id, state) => {
  mkdirSync(DATA_DIRECTORY, { recursive: true });
  writeFileSync(file(id) + '.tmp', JSON.stringify(state, null, 2));
  renameSync(file(id) + '.tmp', file(id));
};

const escapeHtml = (text) =>
  String(text ?? '').replace(
    /[&<>"']/g,
    (character) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        character
      ],
  );
const formatDate = (iso, locale) =>
  new Intl.DateTimeFormat(locale || 'pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(iso));

function prune(state) {
  const days = Number(state.settings?.keepDays ?? 30);
  const limit = Date.now() - days * 86400_000;
  state.publications = state.publications
    .filter((publication) => Date.parse(publication.at) >= limit)
    .slice(0, 100);
  state.seen = state.seen.slice(-500);
}

/**
 * HTML do bloco. O core sanitiza o resultado; aqui só usamos marcação simples com
 * classes.
 */
function renderBlock(state, { props = {}, locale }) {
  const title = props.title || state.settings?.title || 'Novidades';
  const max = Math.max(1, Math.min(20, Number(props.maxItems) || 5));
  const items = [];
  const linked = (link, html) =>
    link ? `<a href="${escapeHtml(link)}">${html}</a>` : html;
  if (props.show !== 'PAGES')
    for (const notice of state.notices)
      items.push({
        at: notice.at,
        html: `<strong>Aviso:</strong> ${linked(notice.link, escapeHtml(notice.text))}`,
      });
  if (props.show !== 'NOTICES') {
    for (const publication of state.publications) {
      const label = publication.title ? escapeHtml(publication.title) : 'Uma página';
      items.push({
        at: publication.at,
        html: `${linked(publication.path, label)} foi atualizada`,
      });
    }
  }
  items.sort((left, right) => right.at.localeCompare(left.at));
  const list = items
    .slice(0, max)
    .map(
      (item) =>
        `<li><time datetime="${escapeHtml(item.at)}">` +
        `${escapeHtml(formatDate(item.at, locale))}</time> ${item.html}</li>`,
    )
    .join('');
  const content = list ? `<ul>${list}</ul>` : '<p>Nada novo por enquanto.</p>';
  return `<section class="cms-updates"><h2>${escapeHtml(title)}</h2>${content}</section>`;
}

/* ---------- PluginRuntimeService ---------- */
const handlers = {
  Describe(_call, callback) {
    callback(null, { manifest: toStruct(MANIFEST) });
  },

  OnLifecycle(call, callback) {
    const { operation, installation } = call.request;
    const id = installation?.id;
    if (!id) return callback(null, { ok: false, message: 'instalação sem id' });
    const state = load(id);
    switch (operation) {
      case 'INSTALL':
      case 'CONFIGURE':
      case 'UPGRADE':
        state.settings = fromStruct(installation.settings);
        save(id, state);
        break;
      case 'UNINSTALL':
        if (existsSync(file(id)))
          renameSync(file(id), file(id) + `.removed-${Date.now()}`);
        break;
      default:
        break; // ENABLE / DISABLE: nada a fazer
    }
    console.log(`[lifecycle] ${operation} ${id}`);
    callback(null, { ok: true, message: '' });
  },

  HandleEvent(call, callback) {
    const { installationId } = call.request;
    const event = fromStruct(call.request.cloudEvent);
    const state = load(installationId);
    // entrega pelo menos uma vez: deduplica pelo id
    if (state.seen.includes(event.id)) return callback(null, {});
    state.seen.push(event.id);
    if (event.data?.action === 'record-publication' && event.data?.kind === 'PAGE') {
      state.publications.unshift({
        itemId: event.data.itemId,
        versionNumber: event.data.versionNumber,
        title: event.data.title ?? '',
        path: event.data.path ?? '',
        at: event.time,
      });
      prune(state);
    }
    save(installationId, state);
    console.log(`[event] ${event.type} ${event.subject ?? ''}`);
    callback(null, {});
  },

  HandleAction(call, callback) {
    const { installationId, action } = call.request;
    const input = fromStruct(call.request.input);
    const state = load(installationId);
    try {
      let output;
      switch (action) {
        case 'render-block':
          output = { html: renderBlock(state, input) };
          break;
        case 'post-notice': {
          const text = String(input.text ?? '').trim();
          if (!text)
            throw Object.assign(new Error('Informe o texto do aviso'), {
              code: grpc.status.INVALID_ARGUMENT,
            });
          const link = String(input.link ?? '').trim();
          if (link && !/^(https?:\/\/|\/)/.test(link))
            throw Object.assign(new Error('Link deve começar com / ou http(s)://'), {
              code: grpc.status.INVALID_ARGUMENT,
            });
          state.notices.unshift({
            text: text.slice(0, 280),
            link,
            at: new Date().toISOString(),
            by: input.__actor ?? '',
          });
          state.notices = state.notices.slice(0, 20);
          save(installationId, state);
          output = { message: 'Aviso publicado', notices: state.notices.length };
          break;
        }
        case 'list':
          output = {
            notices: state.notices,
            publications: state.publications,
            settings: state.settings,
          };
          break;
        case 'clear':
          state.notices = [];
          state.publications = [];
          save(installationId, state);
          output = { message: 'Mural limpo' };
          break;
        default:
          throw Object.assign(new Error(`ação desconhecida: ${action}`), {
            code: grpc.status.UNIMPLEMENTED,
          });
      }
      callback(null, { output: toStruct(output) });
    } catch (error) {
      callback({ code: error.code ?? grpc.status.INTERNAL, details: error.message });
    }
  },
};

/* ---------- servidor ---------- */
const protoFiles = [];
(function walk(directory) {
  for (const name of readdirSync(directory)) {
    const fullPath = join(directory, name);
    if (statSync(fullPath).isDirectory()) walk(fullPath);
    else if (name.endsWith('.proto')) protoFiles.push(relative(PROTO_ROOT, fullPath));
  }
})(join(PROTO_ROOT, 'cms'));
const definition = protoLoader.loadSync(protoFiles, {
  keepCase: false,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true,
  includeDirs: [PROTO_ROOT],
});
const grpcPackage = grpc.loadPackageDefinition(definition);
const server = new grpc.Server();
server.addService(grpcPackage.cms.plugin.v1.PluginRuntimeService.service, handlers);
server.bindAsync(`0.0.0.0:${PORT}`, grpc.ServerCredentials.createInsecure(), (error) => {
  if (error) {
    console.error(error);
    process.exit(1);
  }
  console.log(`cms.updates backend em :${PORT} (${MANIFEST.id}@${MANIFEST.version})`);
});
