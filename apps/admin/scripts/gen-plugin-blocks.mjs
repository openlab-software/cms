// Gera src/generated/pluginBlocks.ts: componentes React dos blocos dos plugins do build, para o canvas do editor.
// Mesmo princípio do site (apps/site/scripts/gen-blocks.mjs): o que aparece no canvas é o mesmo componente do site.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const pluginsDir = resolve(here, '../../../plugins');
const out = resolve(here, '../src/generated');
mkdirSync(out, { recursive: true });
const imports = [];
const entries = [];
for (const dir of existsSync(pluginsDir) ? readdirSync(pluginsDir) : []) {
  const mf = join(pluginsDir, dir, 'plugin.json');
  if (!existsSync(mf)) continue;
  const manifest = JSON.parse(readFileSync(mf, 'utf8'));
  const pkg = JSON.parse(readFileSync(join(pluginsDir, dir, 'package.json'), 'utf8')).name;
  if (existsSync(join(pluginsDir, dir, 'src/site/styles.css'))) imports.push(`import '${pkg}/site/styles.css';`);
  for (const bt of manifest.contributes?.blockTypes ?? []) {
    if ((bt.renderer ?? 'component') !== 'component') continue;
    const v = `m${entries.length}`;
    imports.push(`import ${v} from '${pkg}/${bt.component.replace(/^\.\//, '')}';`);
    entries.push(`  '${bt.rendererKey}': ${v}.component as ComponentType<any>,`);
  }
}
writeFileSync(join(out, 'pluginBlocks.ts'), `// ARQUIVO GERADO por scripts/gen-plugin-blocks.mjs — não edite.
/* eslint-disable @typescript-eslint/no-explicit-any */
import type { ComponentType } from 'react';
${imports.join('\n')}

export const pluginBlocks: Record<string, ComponentType<any>> = {
${entries.join('\n')}
};
`);
console.log(`pluginBlocks.ts: ${entries.length} componentes`);
