// Gera src/generated/pluginBlocks.ts (componentes React dos blocos dos plugins do build,
// para o canvas do editor) e pluginAdmins.ts (o painel de cada plugin, carregado só
// quando alguém o abre).
// Mesmo princípio do site (apps/site/scripts/gen-blocks.mjs): o que aparece no canvas é o
// mesmo componente do site.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const pluginsDirectory = resolve(here, '../../../plugins');
const out = resolve(here, '../src/generated');
mkdirSync(out, { recursive: true });
const imports = ["import '@cms/plugin-sdk/ui.css';"];
const entries = [];
const panels = [];
for (const directory of existsSync(pluginsDirectory)
  ? readdirSync(pluginsDirectory)
  : []) {
  const manifestPath = join(pluginsDirectory, directory, 'plugin.json');
  if (!existsSync(manifestPath)) continue;
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const packageName = JSON.parse(
    readFileSync(join(pluginsDirectory, directory, 'package.json'), 'utf8'),
  ).name;
  if (existsSync(join(pluginsDirectory, directory, 'src/site/styles.css')))
    imports.push(`import '${packageName}/site/styles.css';`);
  if (existsSync(join(pluginsDirectory, directory, 'src/admin/index.tsx')))
    panels.push(`  '${manifest.id}': () => import('${packageName}/admin'),`);
  for (const blockType of manifest.contributes?.blockTypes ?? []) {
    if ((blockType.renderer ?? 'component') !== 'component') continue;
    const moduleName = `pluginBlock${entries.length}`;
    imports.push(
      `import ${moduleName} from '${packageName}/${blockType.component.replace(/^\.\//, '')}';`,
    );
    entries.push(
      `  '${blockType.rendererKey}': ${moduleName}.component as ComponentType<any>,`,
    );
  }
}
writeFileSync(
  join(out, 'pluginBlocks.ts'),
  `// ARQUIVO GERADO por scripts/gen-plugin-blocks.mjs — não edite.
/* eslint-disable @typescript-eslint/no-explicit-any */
import type { ComponentType } from 'react';
${imports.join('\n')}

export const pluginBlocks: Record<string, ComponentType<any>> = {
${entries.join('\n')}
};
`,
);
writeFileSync(
  join(out, 'pluginAdmins.ts'),
  `// ARQUIVO GERADO por scripts/gen-plugin-blocks.mjs — não edite.
import type { PluginAdmin } from '@cms/plugin-sdk/admin';

export const pluginAdmins: Record<string, () => Promise<{ default: PluginAdmin }>> = {
${panels.join('\n')}
};
`,
);
console.log(`pluginAdmins.ts: ${panels.length} painéis`);
console.log(`pluginBlocks.ts: ${entries.length} componentes`);
