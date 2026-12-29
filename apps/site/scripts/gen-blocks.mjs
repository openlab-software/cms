// Gera src/generated/BlockNode.astro a partir dos blocos do core e dos manifestos dos
// plugins.
// Blocos com hydrate != 'none' viram ilhas (client:visible | client:idle | client:load);
// os demais saem só como HTML.
// Blocos de plugins com backend (renderer: backend) chegam com node.html, já sanitizado
// pelo plugin-service.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const out = resolve(here, '../src/generated');
mkdirSync(join(out, 'islands'), { recursive: true });

const core = [
  ['SECTION', 'Section'],
  ['HEADING', 'Heading'],
  ['RICH_TEXT', 'RichText'],
  ['IMAGE', 'Image'],
  ['BUTTON', 'Button'],
  ['SLOT', 'Slot'],
  ['FRAGMENT_REF', 'FragmentRef'],
  ['NAV_BAR', 'NavBar'],
  ['BOX', 'Box'],
];
// Blocos de @cms/blocks que precisam de JavaScript no navegador; os demais saem de lá só
// como HTML.
const ISLANDS = [
  ['TABS', 'Tabs', 'tabs'],
  ['COUNTDOWN', 'Countdown', 'countdown'],
  ['NEWSLETTER', 'Newsletter', 'newsletter'],
];
const imports = core.map(
  ([, componentName]) =>
    `import ${componentName} from '@/blocks/${componentName}.astro';`,
);
const cases = core.map(([code, componentName]) => `  ${code}: ${componentName},`);
const plugin = [];
const styles = ["import '@cms/blocks/styles.css';"];
for (const [code, name, file] of ISLANDS) {
  // wrapper: o Astro precisa importar diretamente o componente React que será hidratado
  writeFileSync(
    join(out, 'islands', `${name}.tsx`),
    `import { ${name} as Component } from '@cms/blocks/${file}';\n` +
      `export default function ${name}(props: any) {\n` +
      `  return <Component {...props} />;\n}\n`,
  );
  imports.push(`import ${name} from './islands/${name}.tsx';`);
  plugin.push({ code, name, hydrate: 'visible' });
}

const pluginsDirectory = join(root, 'plugins');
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
    styles.push(`import '${packageName}/site/styles.css';`);
  for (const blockType of manifest.contributes?.blockTypes ?? []) {
    const name = blockType.code
      .toLowerCase()
      .replace(/(^|_)([a-z])/g, (_, __, letter) => letter.toUpperCase());
    const spec = `${packageName}/${blockType.component.replace(/^\.\//, '')}`;
    // wrapper: o Astro precisa importar diretamente o componente React que será hidratado
    writeFileSync(
      join(out, 'islands', `${name}.tsx`),
      `import blockModule from '${spec}';\nconst Component = blockModule.component as ` +
        `any;\nexport default function ${name}(props: any) { return <Component ` +
        '{...props} />; ' +
        '}\n',
    );
    imports.push(`import ${name} from './islands/${name}.tsx';`);
    plugin.push({ code: blockType.code, name, hydrate: blockType.hydrate ?? 'none' });
  }
}

const directive = { visible: 'client:visible', idle: 'client:idle', load: 'client:load' };
const pluginBranches = plugin
  .map(
    (block) =>
      `{node.type === '${block.code}' && <${block.name} ` +
      `${directive[block.hydrate] ?? ''} ` +
      'id={node.id} props={node.props} data={node.data} ctx={context} />}',
  )
  .join('\n    ');

writeFileSync(
  join(out, 'BlockNode.astro'),
  `---
// ARQUIVO GERADO por scripts/gen-blocks.mjs — não edite.
${imports.join('\n')}
${styles.join('\n')}
import { coreBlocks } from '@cms/blocks';
import BlockNode from './BlockNode.astro';

const core: Record<string, any> = {
  ...coreBlocks,
${cases.join('\n')}
};
const { node, ctx: context } = Astro.props;
const islands = ${JSON.stringify(ISLANDS.map(([code]) => code))};
const Core = islands.includes(node.type) ? undefined : core[node.type];
---
<div data-b={node.id} data-type={node.type}>
  {Core ? (
    <Core
      props={node.props}
      data={node.data}
      ctx={context}
      id={node.id}
      fragment={node.fragment}
    >
      {(node.children ?? []).map((child: any) => (
        <BlockNode node={child} ctx={context} />
      ))}
    </Core>
  ) : (
    <Fragment>
    ${pluginBranches}
    {typeof node.html === 'string' && <div class="plugin-html" set:html={node.html} />}
    </Fragment>
  )}
</div>
`,
);
console.log(
  `BlockNode.astro gerado: ${core.length} blocos em Astro, ` +
    `${plugin.length} ilhas e blocos de plugins`,
);
