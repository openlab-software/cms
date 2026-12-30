// Roda os backends dos plugins de exemplo: um servidor gRPC por plugin, cada um na porta
// que o plugin.json dele declara. O backend em si fica no plugin, em backend/index.mjs:
//
//   export default {
//     async start(tools) {},                      // opcional: preparar o banco
//     actions: { 'chave': (call) => saída },      // ações do manifesto
//     event: (call) => {},                        // eventos assinados
//     render: (call) => 'html',                   // blocos com renderer "backend"
//   };
//
// `call` traz { input, items, event, state, settings, siteId, installationId, tools }.
// `state` são os dados da instalação: um objeto que o backend altera e o host grava em
// arquivo quando a chamada termina bem. As chamadas de uma instalação entram em fila,
// então duas reservas simultâneas nunca enxergam a mesma vaga.
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import { fromStruct, toStruct } from './struct.mjs';
import { tools } from './tools.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const PROTO_ROOT = join(root, 'packages/contracts/proto');
const DATA_DIRECTORY = process.env.DATA_DIR ?? join(root, 'tools/plugin-backends/.data');
const HANDLED_EVENTS_KEPT = 500;

const directories = (path) =>
  existsSync(path) ? readdirSync(path).map((name) => join(path, name)) : [];

/** Plugins com backend/index.mjs; o do registro guarda o manifesto em package/. */
const packages = [
  ...directories(join(root, 'plugins')),
  ...directories(join(root, 'plugins-remote')),
].flatMap((directory) => {
  const entry = join(directory, 'backend/index.mjs');
  const manifest = ['plugin.json', 'package/plugin.json']
    .map((name) => join(directory, name))
    .find(existsSync);
  return manifest && existsSync(entry) ? [{ entry, manifest }] : [];
});

/** Dados de cada instalação, com fila de chamadas e gravação só do que deu certo. */
function createStore(pluginId) {
  const directory = join(DATA_DIRECTORY, pluginId);
  mkdirSync(directory, { recursive: true });
  const queues = new Map();
  const fileOf = (id) => {
    if (!/^[a-zA-Z0-9-]+$/.test(id ?? '')) tools.fail('Instalação sem id');
    return join(directory, `${id}.json`);
  };
  const read = (id) =>
    existsSync(fileOf(id))
      ? JSON.parse(readFileSync(fileOf(id), 'utf8'))
      : { siteId: '', settings: {}, handledEvents: [], state: {} };
  const write = (id, record) => {
    writeFileSync(`${fileOf(id)}.tmp`, JSON.stringify(record));
    renameSync(`${fileOf(id)}.tmp`, fileOf(id));
  };
  return {
    change(id, work) {
      const previous = queues.get(id) ?? Promise.resolve();
      const next = previous.then(async () => {
        const record = read(id);
        const result = await work(record);
        write(id, record);
        return result;
      });
      queues.set(
        id,
        next.catch(() => undefined),
      );
      return next;
    },
    archive(id) {
      if (existsSync(fileOf(id)))
        renameSync(fileOf(id), `${fileOf(id)}.removed-${Date.now()}`);
    },
  };
}

/** Função do backend → método gRPC, com o erro no formato que o core entende. */
const unary = (pluginId, work) => (call, callback) => {
  Promise.resolve()
    .then(() => work(call.request))
    .then(
      (reply) => callback(null, reply),
      (error) => {
        if (!error.code) console.error(`[${pluginId}]`, error);
        callback({
          code: typeof error.code === 'number' ? error.code : grpc.status.INTERNAL,
          details: typeof error.code === 'number' ? error.message : 'Erro no plugin',
        });
      },
    );
};

function servicesOf(manifest, backend) {
  const store = createStore(manifest.id);
  const callOf = (installationId, { state, settings, siteId }, rest) => ({
    installationId,
    siteId,
    settings,
    state,
    tools,
    ...rest,
  });
  return {
    Describe: async () => ({ manifest: toStruct(manifest) }),

    async OnLifecycle({ operation, installation }) {
      if (operation === 'UNINSTALL') store.archive(installation.id);
      else
        await store.change(installation.id, (record) => {
          record.siteId = installation.siteId;
          record.settings = fromStruct(installation.settings);
        });
      console.log(`[${manifest.id}] ${operation}`);
      return { ok: true, message: '' };
    },

    async HandleEvent({ installationId, cloudEvent }) {
      const event = fromStruct(cloudEvent);
      await store.change(installationId, async (record) => {
        // o core entrega pelo menos uma vez: o mesmo evento pode voltar
        if (record.handledEvents.includes(event.id)) return;
        await backend.event?.(callOf(installationId, record, { event }));
        record.handledEvents = [...record.handledEvents, event.id].slice(
          -HANDLED_EVENTS_KEPT,
        );
      });
      return {};
    },

    async HandleAction({ installationId, action, input: struct }) {
      const { __items: items = [], ...input } = fromStruct(struct);
      const output = await store.change(installationId, async (record) => {
        const call = callOf(installationId, record, { input, items });
        if (action === 'render-block') return { html: await backend.render(call) };
        const run = Object.hasOwn(backend.actions, action) && backend.actions[action];
        if (!run) tools.fail(`Ação desconhecida: ${action}`);
        return run(call);
      });
      return { output: toStruct(output ?? {}) };
    },
  };
}

function loadContract() {
  const files = readdirSync(join(PROTO_ROOT, 'cms'), { recursive: true })
    .filter((name) => name.endsWith('.proto'))
    .map((name) => relative(PROTO_ROOT, join(PROTO_ROOT, 'cms', name)));
  const definition = protoLoader.loadSync(files, {
    longs: String,
    enums: String,
    defaults: true,
    oneofs: true,
    includeDirs: [PROTO_ROOT],
  });
  return grpc.loadPackageDefinition(definition).cms.plugin.v1.PluginRuntimeService;
}

const contract = loadContract();
for (const { entry, manifest: path } of packages) {
  const manifest = JSON.parse(readFileSync(path, 'utf8'));
  const port = Number(manifest.backend.defaultUrl.split(':')[1]);
  // um plugin com problema não derruba os outros
  try {
    const { default: backend } = await import(pathToFileURL(entry).href);
    await backend.start?.(tools);
    const server = new grpc.Server();
    const methods = Object.entries(servicesOf(manifest, backend)).map(([name, work]) => [
      name,
      unary(manifest.id, work),
    ]);
    server.addService(contract.service, Object.fromEntries(methods));
    await new Promise((done, failed) =>
      server.bindAsync(
        `0.0.0.0:${port}`,
        grpc.ServerCredentials.createInsecure(),
        (error) => (error ? failed(error) : done()),
      ),
    );
    console.log(`${manifest.id}@${manifest.version} em :${port}`);
  } catch (error) {
    console.error(`${manifest.id} não subiu:`, error);
  }
}
