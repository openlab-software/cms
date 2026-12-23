// Registro remoto de plugins (exemplo, sem dependências).
// Publica cada pasta <PACKAGES_DIR>/<plugin>/package como <id>/<versão>/ e gera
// /index.json com o sha256 de cada arquivo.
// O plugin-service baixa o índice, confere cada arquivo pelo sha256 e só então lista o
// plugin na loja.
// Em produção, troque por um bucket/CDN estático com o mesmo formato (index.json +
// arquivos).
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, relative, resolve, sep } from 'node:path';

const PACKAGES_DIRECTORY = resolve(process.env.PACKAGES_DIR ?? '../../plugins-remote');
const PORT = Number(process.env.PORT ?? 8090);

function build() {
  const files = new Map(); // "<id>/<versão>/<arquivo>" -> Buffer
  const plugins = [];
  for (const name of existsSync(PACKAGES_DIRECTORY)
    ? readdirSync(PACKAGES_DIRECTORY)
    : []) {
    const directory = join(PACKAGES_DIRECTORY, name, 'package');
    if (!existsSync(join(directory, 'plugin.json'))) continue;
    const manifest = JSON.parse(readFileSync(join(directory, 'plugin.json'), 'utf8'));
    const base = `${manifest.id}/${manifest.version}`;
    const digests = {};
    (function walk(current) {
      for (const name of readdirSync(current)) {
        const fullPath = join(current, name);
        if (statSync(fullPath).isDirectory()) walk(fullPath);
        else {
          const relativePath = relative(directory, fullPath).split(sep).join('/');
          const buffer = readFileSync(fullPath);
          digests[relativePath] = createHash('sha256').update(buffer).digest('hex');
          files.set(`${base}/${relativePath}`, buffer);
        }
      }
    })(directory);
    plugins.push({
      id: manifest.id,
      version: manifest.version,
      path: base,
      files: digests,
    });
  }
  return {
    index: { schemaVersion: 1, generatedAt: new Date().toISOString(), plugins },
    files,
  };
}

createServer((request, response) => {
  const { index, files } = build(); // relê a cada requisição: publicar = copiar a pasta
  const path = decodeURIComponent(new URL(request.url, 'http://x').pathname).replace(
    /^\/+/,
    '',
  );
  if (path === 'health') {
    response.writeHead(200);
    return response.end('ok');
  }
  if (path === 'index.json') {
    response.writeHead(200, { 'content-type': 'application/json' });
    return response.end(JSON.stringify(index, null, 2));
  }
  const buffer = files.get(path);
  if (!buffer) {
    response.writeHead(404);
    return response.end('not found');
  }
  response.writeHead(200, {
    'content-type': path.endsWith('.json')
      ? 'application/json'
      : 'application/octet-stream',
  });
  response.end(buffer);
}).listen(PORT, () =>
  console.log(`registro de plugins em :${PORT} (pacotes de ${PACKAGES_DIRECTORY})`),
);
