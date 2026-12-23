import typescriptParser from '@typescript-eslint/parser';
import stylistic from '@stylistic/eslint-plugin';
import * as astroParser from 'astro-eslint-parser';
import declarativeNames from './tools/lint/declarative-names.mjs';

// Regras citadas em comentários eslint-disable do código, mas ainda não adotadas: existem
// vazias para o ESLint reconhecer os comentários.
const notAdopted = { create: () => ({}) };
const plugins = {
  '@stylistic': stylistic,
  cms: { rules: { 'declarative-names': declarativeNames } },
  '@typescript-eslint': { rules: { 'no-explicit-any': notAdopted } },
  'react-hooks': { rules: { 'exhaustive-deps': notAdopted } },
};
const rules = {
  'cms/declarative-names': 'error',
  // Mesma largura do Prettier (.prettierrc.json). URLs e regex não podem ser quebradas.
  '@stylistic/max-len': [
    'error',
    { code: 90, tabWidth: 2, ignoreUrls: true, ignoreRegExpLiterals: true },
  ],
};
const linterOptions = { reportUnusedDisableDirectives: 'off' };

export default [
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/.astro/**',
      '**/.turbo/**',
      '**/src/generated/**',
      '.claude/**',
      '.impeccable/**',
      'OpenLab Design System/**',
    ],
  },
  {
    files: ['**/*.{js,mjs,cjs,jsx,ts,mts,tsx}'],
    languageOptions: {
      parser: typescriptParser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    linterOptions,
    plugins,
    rules,
  },
  {
    files: ['**/*.astro'],
    languageOptions: {
      parser: astroParser,
      parserOptions: { parser: typescriptParser, extraFileExtensions: ['.astro'] },
    },
    linterOptions,
    plugins,
    rules,
  },
];
