// Gera src/generated/BlockNode.astro a partir dos blocos do core e dos manifestos dos plugins.
// Blocos com hydrate != 'none' viram ilhas (client:visible | client:idle | client:load); os demais saem só como HTML.
// Blocos de plugins com backend (renderer: backend) chegam com node.html, já sanitizado pelo plugin-service.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const out = resolve(here, '../src/generated');
mkdirSync(join(out, 'islands'), { recursive: true });

const core = [
  ['SECTION', 'Section'], ['HEADING', 'Heading'], ['RICH_TEXT', 'RichText'], ['IMAGE', 'Image'],
  ['BUTTON', 'Button'], ['SLOT', 'Slot'], ['FRAGMENT_REF', 'FragmentRef'], ['NAV_BAR', 'NavBar'],
];
const imports = core.map(([, n]) => `import ${n} from '../blocks/${n}.astro';`);
const cases = core.map(([code, n]) => `  ${code}: ${n},`);
const plugin = [];
const styles = [];

const pluginsDir = join(root, 'plugins');
for (const dir of existsSync(pluginsDir) ? readdirSync(pluginsDir) : []) {
  const mf = join(pluginsDir, dir, 'plugin.json');
  if (!existsSync(mf)) continue;
  const manifest = JSON.parse(readFileSync(mf, 'utf8'));
  const pkg = JSON.parse(readFileSync(join(pluginsDir, dir, 'package.json'), 'utf8')).name;
  if (existsSync(join(pluginsDir, dir, 'src/site/styles.css'))) styles.push(`import '${pkg}/site/styles.css';`);
  for (const bt of manifest.contributes?.blockTypes ?? []) {
    const name = bt.code.toLowerCase().replace(/(^|_)([a-z])/g, (_, __, c) => c.toUpperCase());
    const spec = `${pkg}/${bt.component.replace(/^\.\//, '')}`;
    // wrapper: o Astro precisa importar diretamente o componente React que será hidratado
    writeFileSync(join(out, 'islands', `${name}.tsx`),
      `import mod from '${spec}';\nconst C = mod.component as any;\nexport default function ${name}(p: any) { return <C {...p} />; }\n`);
    imports.push(`import ${name} from './islands/${name}.tsx';`);
    plugin.push({ code: bt.code, name, hydrate: bt.hydrate ?? 'none' });
  }
}

const directive = { visible: 'client:visible', idle: 'client:idle', load: 'client:load' };
const pluginBranches = plugin.map((p) =>
  `{node.type === '${p.code}' && <${p.name} ${directive[p.hydrate] ?? ''} id={node.id} props={node.props} data={node.data} ctx={ctx} />}`).join('\n    ');

writeFileSync(join(out, 'BlockNode.astro'), `---
// ARQUIVO GERADO por scripts/gen-blocks.mjs — não edite.
${imports.join('\n')}
${styles.join('\n')}
import BlockNode from './BlockNode.astro';

const core: Record<string, any> = {
${cases.join('\n')}
};
const { node, ctx } = Astro.props;
const Core = core[node.type];
---
<div data-b={node.id} data-type={node.type}>
  {Core ? (
    <Core props={node.props} data={node.data} ctx={ctx} id={node.id} fragment={node.fragment}>
      {(node.children ?? []).map((child: any) => <BlockNode node={child} ctx={ctx} />)}
    </Core>
  ) : (
    <Fragment>
    ${pluginBranches}
    {typeof node.html === 'string' && <div class="plugin-html" set:html={node.html} />}
    </Fragment>
  )}
</div>
`);
console.log(`BlockNode.astro gerado: ${core.length} blocos do core, ${plugin.length} de plugins`);
