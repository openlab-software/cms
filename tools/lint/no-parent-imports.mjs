// Falha se algum módulo importar por caminho relativo de uma pasta anterior ('../x').
// Use './x' na mesma pasta ou abaixo, '@/x' em apps/* e '#x' em services/* e plugins/*
// (campo
// "imports" do package.json).
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const files = execFileSync(
  'git',
  [
    'ls-files',
    '-co',
    '--exclude-standard',
    '--',
    '*.ts',
    '*.tsx',
    '*.mts',
    '*.js',
    '*.jsx',
    '*.mjs',
    '*.cjs',
    '*.astro',
    '*.css',
  ],
  { encoding: 'utf8' },
)
  .split('\n')
  .filter((file) => file && !file.startsWith('.') && existsSync(file));
// Cobre from, import, import(), require() e @import, com qualquer tipo de aspas.
const PARENT =
  /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)(['"`])(?:\.\/)*\.\.(?:\/[^'"`]*)?\1/g;

const found = [];
for (const file of files) {
  const text = readFileSync(file, 'utf8');
  for (const match of text.matchAll(PARENT))
    found.push(
      `${file}:${text.slice(0, match.index).split('\n').length}  ${match[0].replace(/\s+/g, ' ')}`,
    );
}
if (found.length) {
  console.error(
    `Imports de pastas anteriores não são permitidos (${found.length}):\n  ` +
      found.join('\n  '),
  );
  process.exit(1);
}
console.log(`Imports: ${files.length} arquivos, nenhum '../'.`);
