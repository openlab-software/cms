// Registro remoto de plugins (exemplo, sem dependências).
// Publica cada pasta <PACKAGES_DIR>/<plugin>/package como <id>/<versão>/ e gera /index.json com o sha256 de cada arquivo.
// O plugin-service baixa o índice, confere cada arquivo pelo sha256 e só então lista o plugin na loja.
// Em produção, troque por um bucket/CDN estático com o mesmo formato (index.json + arquivos).
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, relative, resolve, sep } from 'node:path';

const PACKAGES_DIR = resolve(process.env.PACKAGES_DIR ?? '../../plugins-remote');
const PORT = Number(process.env.PORT ?? 8090);

function build() {
  const files = new Map(); // "<id>/<versão>/<arquivo>" -> Buffer
  const plugins = [];
  for (const name of existsSync(PACKAGES_DIR) ? readdirSync(PACKAGES_DIR) : []) {
    const dir = join(PACKAGES_DIR, name, 'package');
    if (!existsSync(join(dir, 'plugin.json'))) continue;
    const manifest = JSON.parse(readFileSync(join(dir, 'plugin.json'), 'utf8'));
    const base = `${manifest.id}/${manifest.version}`;
    const digests = {};
    (function walk(d) {
      for (const n of readdirSync(d)) {
        const p = join(d, n);
        if (statSync(p).isDirectory()) walk(p);
        else {
          const rel = relative(dir, p).split(sep).join('/');
          const buf = readFileSync(p);
          digests[rel] = createHash('sha256').update(buf).digest('hex');
          files.set(`${base}/${rel}`, buf);
        }
      }
    })(dir);
    plugins.push({ id: manifest.id, version: manifest.version, path: base, files: digests });
  }
  return { index: { schemaVersion: 1, generatedAt: new Date().toISOString(), plugins }, files };
}

createServer((req, res) => {
  const { index, files } = build(); // relê a cada requisição: publicar = copiar a pasta
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '');
  if (path === 'health') { res.writeHead(200); return res.end('ok'); }
  if (path === 'index.json') {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify(index, null, 2));
  }
  const buf = files.get(path);
  if (!buf) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'content-type': path.endsWith('.json') ? 'application/json' : 'application/octet-stream' });
  res.end(buf);
}).listen(PORT, () => console.log(`registro de plugins em :${PORT} (pacotes de ${PACKAGES_DIR})`));
