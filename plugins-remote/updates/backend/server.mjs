// Backend do plugin "Mural de novidades" (cms.updates).
// Implementa cms.plugin.v1.PluginRuntimeService — o contrato que qualquer backend de plugin segue, em qualquer linguagem.
// Estado em arquivo JSON por instalação (DATA_DIR); em produção, use o banco que preferir.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, renameSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';

const here = dirname(fileURLToPath(import.meta.url));
const PROTO_ROOT = process.env.PROTO_ROOT ?? resolve(here, '../../../packages/contracts/proto');
const MANIFEST = JSON.parse(readFileSync(process.env.MANIFEST_PATH ?? resolve(here, '../package/plugin.json'), 'utf8'));
const DATA_DIR = process.env.DATA_DIR ?? resolve(here, '.data');
const PORT = Number(process.env.PORT ?? 50070);
mkdirSync(DATA_DIR, { recursive: true });

/* ---------- Struct do protobuf <-> objeto ---------- */
const toValue = (v) => v === null || v === undefined ? { nullValue: 'NULL_VALUE' }
  : typeof v === 'number' ? { numberValue: v } : typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { boolValue: v }
    : Array.isArray(v) ? { listValue: { values: v.map(toValue) } } : { structValue: toStruct(v) };
const toStruct = (o) => ({ fields: Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => v !== undefined).map(([k, v]) => [k, toValue(v)])) });
const fromValue = (v) => {
  if (!v) return null;
  switch (v.kind ?? Object.keys(v).find((k) => k.endsWith('Value'))) {
    case 'numberValue': return v.numberValue;
    case 'stringValue': return v.stringValue;
    case 'boolValue': return v.boolValue;
    case 'structValue': return fromStruct(v.structValue);
    case 'listValue': return (v.listValue?.values ?? []).map(fromValue);
    default: return null;
  }
};
const fromStruct = (s) => Object.fromEntries(Object.entries(s?.fields ?? {}).map(([k, v]) => [k, fromValue(v)]));

/* ---------- estado ---------- */
const file = (id) => join(DATA_DIR, `${id.replace(/[^a-zA-Z0-9-]/g, '')}.json`);
const load = (id) => existsSync(file(id)) ? JSON.parse(readFileSync(file(id), 'utf8'))
  : { settings: {}, notices: [], publications: [], seen: [] };
const save = (id, state) => { mkdirSync(DATA_DIR, { recursive: true }); writeFileSync(file(id) + '.tmp', JSON.stringify(state, null, 2)); renameSync(file(id) + '.tmp', file(id)); };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = (iso, locale) => new Intl.DateTimeFormat(locale || 'pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).format(new Date(iso));

function prune(state) {
  const days = Number(state.settings?.keepDays ?? 30);
  const limit = Date.now() - days * 86400_000;
  state.publications = state.publications.filter((p) => Date.parse(p.at) >= limit).slice(0, 100);
  state.seen = state.seen.slice(-500);
}

/** HTML do bloco. O core sanitiza o resultado; aqui só usamos marcação simples com classes. */
function renderBlock(state, { props = {}, locale }) {
  const title = props.title || state.settings?.title || 'Novidades';
  const max = Math.max(1, Math.min(20, Number(props.maxItems) || 5));
  const items = [];
  if (props.show !== 'PAGES') for (const n of state.notices) items.push({ at: n.at, html: `<strong>Aviso:</strong> ${n.link ? `<a href="${esc(n.link)}">${esc(n.text)}</a>` : esc(n.text)}` });
  if (props.show !== 'NOTICES') {
    for (const p of state.publications) {
      const label = p.title ? esc(p.title) : 'Uma página';
      items.push({ at: p.at, html: `${p.path ? `<a href="${esc(p.path)}">${label}</a>` : label} foi atualizada` });
    }
  }
  items.sort((a, b) => b.at.localeCompare(a.at));
  const list = items.slice(0, max).map((i) => `<li><time datetime="${esc(i.at)}">${esc(fmt(i.at, locale))}</time> ${i.html}</li>`).join('');
  return `<section class="cms-updates"><h2>${esc(title)}</h2>${list ? `<ul>${list}</ul>` : '<p>Nada novo por enquanto.</p>'}</section>`;
}

/* ---------- PluginRuntimeService ---------- */
const handlers = {
  Describe(_call, cb) {
    cb(null, { manifest: toStruct(MANIFEST) });
  },

  OnLifecycle(call, cb) {
    const { operation, installation } = call.request;
    const id = installation?.id;
    if (!id) return cb(null, { ok: false, message: 'instalação sem id' });
    const state = load(id);
    switch (operation) {
      case 'INSTALL':
      case 'CONFIGURE':
      case 'UPGRADE':
        state.settings = fromStruct(installation.settings);
        save(id, state);
        break;
      case 'UNINSTALL':
        if (existsSync(file(id))) renameSync(file(id), file(id) + `.removed-${Date.now()}`);
        break;
      default: break; // ENABLE / DISABLE: nada a fazer
    }
    console.log(`[lifecycle] ${operation} ${id}`);
    cb(null, { ok: true, message: '' });
  },

  HandleEvent(call, cb) {
    const { installationId } = call.request;
    const evt = fromStruct(call.request.cloudEvent);
    const state = load(installationId);
    if (state.seen.includes(evt.id)) return cb(null, {}); // entrega pelo menos uma vez: deduplica pelo id
    state.seen.push(evt.id);
    if (evt.data?.action === 'record-publication' && evt.data?.kind === 'PAGE') {
      state.publications.unshift({ itemId: evt.data.itemId, versionNumber: evt.data.versionNumber, title: evt.data.title ?? '', path: evt.data.path ?? '', at: evt.time });
      prune(state);
    }
    save(installationId, state);
    console.log(`[event] ${evt.type} ${evt.subject ?? ''}`);
    cb(null, {});
  },

  HandleAction(call, cb) {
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
          if (!text) throw Object.assign(new Error('Informe o texto do aviso'), { code: grpc.status.INVALID_ARGUMENT });
          const link = String(input.link ?? '').trim();
          if (link && !/^(https?:\/\/|\/)/.test(link)) throw Object.assign(new Error('Link deve começar com / ou http(s)://'), { code: grpc.status.INVALID_ARGUMENT });
          state.notices.unshift({ text: text.slice(0, 280), link, at: new Date().toISOString(), by: input.__actor ?? '' });
          state.notices = state.notices.slice(0, 20);
          save(installationId, state);
          output = { message: 'Aviso publicado', notices: state.notices.length };
          break;
        }
        case 'list':
          output = { notices: state.notices, publications: state.publications, settings: state.settings };
          break;
        case 'clear':
          state.notices = []; state.publications = [];
          save(installationId, state);
          output = { message: 'Mural limpo' };
          break;
        default:
          throw Object.assign(new Error(`ação desconhecida: ${action}`), { code: grpc.status.UNIMPLEMENTED });
      }
      cb(null, { output: toStruct(output) });
    } catch (e) {
      cb({ code: e.code ?? grpc.status.INTERNAL, details: e.message });
    }
  },
};

/* ---------- servidor ---------- */
const protoFiles = [];
(function walk(d) { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (n.endsWith('.proto')) protoFiles.push(relative(PROTO_ROOT, p)); } })(join(PROTO_ROOT, 'cms'));
const def = protoLoader.loadSync(protoFiles, { keepCase: false, longs: String, enums: String, defaults: true, oneofs: true, includeDirs: [PROTO_ROOT] });
const pkg = grpc.loadPackageDefinition(def);
const server = new grpc.Server();
server.addService(pkg.cms.plugin.v1.PluginRuntimeService.service, handlers);
server.bindAsync(`0.0.0.0:${PORT}`, grpc.ServerCredentials.createInsecure(), (err) => {
  if (err) { console.error(err); process.exit(1); }
  console.log(`cms.updates backend em :${PORT} (${MANIFEST.id}@${MANIFEST.version})`);
});
