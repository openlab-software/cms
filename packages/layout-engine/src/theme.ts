/**
 * Tema do site: a lista de opções que o admin mostra, os valores padrão, a validação e o
 * CSS gerado.
 * O mesmo código roda no content-service (valida e gera o CSS na publicação), no site
 * (valores padrão) e no admin (prévia).
 * Os blocos, inclusive os de plugins, só leem as variáveis --cms-*: para o tema mudar
 * algo novo, crie a opção aqui e a variável em themeVariables.
 */

export type ThemeTokenGroup = 'COLOR' | 'TYPOGRAPHY' | 'SPACING' | 'RADIUS';
export type ThemeTokens = Record<string, string>;
interface TokenBase {
  key: string;
  group: ThemeTokenGroup;
  label: string;
  help?: string;
  defaultValue: string;
}
export type ThemeTokenDefinition = TokenBase &
  (
    | { kind: 'color' }
    | { kind: 'choice'; options: readonly { value: string; label: string }[] }
    | { kind: 'number'; minimum: number; maximum: number; step: number; unit: string }
  );

/**
 * Fontes oferecidas. As que têm "Variable" no nome vêm de @fontsource-variable,
 * importadas no site (Layout.astro) e no admin (editor/siteFonts.ts).
 */
const FONTS: Record<string, { label: string; family: string }> = {
  'geist-mono': { label: 'Geist Mono', family: "'Geist Mono Variable', monospace" },
  inter: { label: 'Inter', family: "'Inter Variable', system-ui, sans-serif" },
  montserrat: {
    label: 'Montserrat',
    family: "'Montserrat Variable', system-ui, sans-serif",
  },
  lora: { label: 'Lora', family: "'Lora Variable', Georgia, serif" },
  'playfair-display': {
    label: 'Playfair Display',
    family: "'Playfair Display Variable', Georgia, serif",
  },
  system: { label: 'Fonte do aparelho', family: 'system-ui, sans-serif' },
};
const FONT_OPTIONS = Object.entries(FONTS).map(([value, { label }]) => ({
  value,
  label,
}));

/**
 * Os valores padrão são os do OpenLab UI: um site sem tema publicado fica igual a um site
 * com o tema "Padrão".
 */
export const THEME_TOKENS: readonly ThemeTokenDefinition[] = [
  {
    key: 'color.primary',
    group: 'COLOR',
    kind: 'color',
    label: 'Principal',
    help: 'Botões, links e seções em destaque',
    defaultValue: '#171717',
  },
  {
    key: 'color.onPrimary',
    group: 'COLOR',
    kind: 'color',
    label: 'Texto sobre a principal',
    defaultValue: '#fafafa',
  },
  {
    key: 'color.background',
    group: 'COLOR',
    kind: 'color',
    label: 'Fundo da página',
    defaultValue: '#ffffff',
  },
  {
    key: 'color.surface',
    group: 'COLOR',
    kind: 'color',
    label: 'Superfície',
    help: 'Cabeçalho, cartões, campos e seções com fundo',
    defaultValue: '#ffffff',
  },
  {
    key: 'color.text',
    group: 'COLOR',
    kind: 'color',
    label: 'Texto',
    defaultValue: '#0a0a0a',
  },
  {
    key: 'color.muted',
    group: 'COLOR',
    kind: 'color',
    label: 'Texto secundário',
    help: 'Rodapé, datas e legendas',
    defaultValue: '#737373',
  },
  {
    key: 'color.border',
    group: 'COLOR',
    kind: 'color',
    label: 'Bordas',
    defaultValue: '#e5e5e5',
  },
  {
    key: 'font.heading',
    group: 'TYPOGRAPHY',
    kind: 'choice',
    label: 'Fonte dos títulos',
    options: FONT_OPTIONS,
    defaultValue: 'geist-mono',
  },
  {
    key: 'font.headingWeight',
    group: 'TYPOGRAPHY',
    kind: 'choice',
    label: 'Peso dos títulos',
    defaultValue: '500',
    options: [
      { value: '400', label: 'Normal' },
      { value: '500', label: 'Médio' },
      { value: '600', label: 'Seminegrito' },
      { value: '700', label: 'Negrito' },
    ],
  },
  {
    key: 'font.body',
    group: 'TYPOGRAPHY',
    kind: 'choice',
    label: 'Fonte do texto',
    options: FONT_OPTIONS,
    defaultValue: 'geist-mono',
  },
  {
    key: 'font.size',
    group: 'TYPOGRAPHY',
    kind: 'number',
    label: 'Tamanho do texto',
    help: 'Os títulos crescem junto',
    minimum: 14,
    maximum: 20,
    step: 1,
    unit: 'px',
    defaultValue: '16',
  },
  {
    key: 'space.scale',
    group: 'SPACING',
    kind: 'choice',
    label: 'Espaçamento',
    defaultValue: '1',
    options: [
      { value: '0.75', label: 'Compacto' },
      { value: '1', label: 'Normal' },
      { value: '1.25', label: 'Amplo' },
      { value: '1.5', label: 'Muito amplo' },
    ],
  },
  {
    key: 'space.container',
    group: 'SPACING',
    kind: 'number',
    label: 'Largura do conteúdo',
    minimum: 800,
    maximum: 1600,
    step: 40,
    unit: 'px',
    defaultValue: '1200',
  },
  {
    key: 'radius.base',
    group: 'RADIUS',
    kind: 'number',
    label: 'Arredondamento',
    help: 'Botões, imagens, campos e cartões',
    minimum: 0,
    maximum: 32,
    step: 1,
    unit: 'px',
    defaultValue: '0',
  },
];

export const DEFAULT_THEME: ThemeTokens = Object.fromEntries(
  THEME_TOKENS.map((token) => [token.key, token.defaultValue]),
);

export const THEME_CATEGORIES = {
  PROFESSIONAL: 'Profissional',
  CONTENT: 'Conteúdo',
  CREATIVE: 'Criativo',
  DARK: 'Escuro',
} as const;
export type ThemeCategory = keyof typeof THEME_CATEGORIES;
export interface ThemePreset {
  code: string;
  name: string;
  category: ThemeCategory;
  description: string;
  tokens: ThemeTokens;
}

/**
 * Catálogo de temas prontos: o admin usa um deles direto ou como ponto de partida. Tema
 * novo entra aqui, sem avisos de contraste.
 */
export const THEME_PRESETS: readonly ThemePreset[] = [
  {
    code: 'default',
    name: 'Padrão',
    category: 'PROFESSIONAL',
    description: 'Preto e branco, cantos retos e fonte de código.',
    tokens: DEFAULT_THEME,
  },
  {
    code: 'openlab',
    name: 'OpenLab',
    category: 'PROFESSIONAL',
    description: 'A identidade do OpenLab: verde profundo e fonte de código.',
    tokens: {
      'color.primary': '#0f6e56',
      'color.onPrimary': '#ffffff',
      'color.background': '#ffffff',
      'color.surface': '#f1f7f4',
      'color.text': '#111111',
      'color.muted': '#4a665c',
      'color.border': '#d3e2dc',
      'font.heading': 'geist-mono',
      'font.headingWeight': '500',
      'font.body': 'geist-mono',
      'font.size': '16',
      'space.scale': '1',
      'space.container': '1200',
      'radius.base': '6',
    },
  },
  {
    code: 'corporate',
    name: 'Corporativo',
    category: 'PROFESSIONAL',
    description: 'Azul e sem serifa, para empresas e serviços.',
    tokens: {
      'color.primary': '#1d4ed8',
      'color.onPrimary': '#ffffff',
      'color.background': '#ffffff',
      'color.surface': '#f4f7fb',
      'color.text': '#0f172a',
      'color.muted': '#52607a',
      'color.border': '#d8e0ec',
      'font.heading': 'inter',
      'font.headingWeight': '600',
      'font.body': 'inter',
      'font.size': '16',
      'space.scale': '1',
      'space.container': '1200',
      'radius.base': '8',
    },
  },
  {
    code: 'academic',
    name: 'Acadêmico',
    category: 'PROFESSIONAL',
    description: 'Azul-marinho e títulos com serifa, para escolas e cursos.',
    tokens: {
      'color.primary': '#1e3a5f',
      'color.onPrimary': '#ffffff',
      'color.background': '#ffffff',
      'color.surface': '#f3f5f8',
      'color.text': '#16202c',
      'color.muted': '#55616f',
      'color.border': '#d5dce4',
      'font.heading': 'lora',
      'font.headingWeight': '600',
      'font.body': 'inter',
      'font.size': '16',
      'space.scale': '1',
      'space.container': '1160',
      'radius.base': '4',
    },
  },
  {
    code: 'health',
    name: 'Saúde',
    category: 'PROFESSIONAL',
    description: 'Verde-água leve e cantos macios, para clínicas e bem-estar.',
    tokens: {
      'color.primary': '#0f766e',
      'color.onPrimary': '#ffffff',
      'color.background': '#ffffff',
      'color.surface': '#effaf8',
      'color.text': '#12302d',
      'color.muted': '#4b6663',
      'color.border': '#cfe5e1',
      'font.heading': 'montserrat',
      'font.headingWeight': '600',
      'font.body': 'inter',
      'font.size': '16',
      'space.scale': '1.25',
      'space.container': '1160',
      'radius.base': '16',
    },
  },
  {
    code: 'editorial',
    name: 'Editorial',
    category: 'CONTENT',
    description: 'Cara de revista: serifa, papel claro e texto maior para ler.',
    tokens: {
      'color.primary': '#9a3412',
      'color.onPrimary': '#ffffff',
      'color.background': '#fffdf9',
      'color.surface': '#f8f3ea',
      'color.text': '#1c1917',
      'color.muted': '#6b625b',
      'color.border': '#e5dccd',
      'font.heading': 'playfair-display',
      'font.headingWeight': '600',
      'font.body': 'lora',
      'font.size': '18',
      'space.scale': '1.25',
      'space.container': '1080',
      'radius.base': '2',
    },
  },
  {
    code: 'minimal',
    name: 'Minimalista',
    category: 'CONTENT',
    description: 'Quase só texto: a fonte do aparelho e muito espaço em branco.',
    tokens: {
      'color.primary': '#27272a',
      'color.onPrimary': '#ffffff',
      'color.background': '#ffffff',
      'color.surface': '#fafafa',
      'color.text': '#18181b',
      'color.muted': '#63636b',
      'color.border': '#e4e4e7',
      'font.heading': 'system',
      'font.headingWeight': '600',
      'font.body': 'system',
      'font.size': '17',
      'space.scale': '1.5',
      'space.container': '960',
      'radius.base': '0',
    },
  },
  {
    code: 'cozy',
    name: 'Acolhedor',
    category: 'CONTENT',
    description: 'Terracota e creme, para restaurantes, ateliês e lojas pequenas.',
    tokens: {
      'color.primary': '#a63d2f',
      'color.onPrimary': '#ffffff',
      'color.background': '#fffaf5',
      'color.surface': '#fbeee3',
      'color.text': '#2d1a14',
      'color.muted': '#74564b',
      'color.border': '#ecd6c6',
      'font.heading': 'lora',
      'font.headingWeight': '700',
      'font.body': 'lora',
      'font.size': '17',
      'space.scale': '1',
      'space.container': '1120',
      'radius.base': '10',
    },
  },
  {
    code: 'vibrant',
    name: 'Vibrante',
    category: 'CREATIVE',
    description: 'Roxo forte e botões redondos, para eventos e campanhas.',
    tokens: {
      'color.primary': '#7c22ce',
      'color.onPrimary': '#ffffff',
      'color.background': '#ffffff',
      'color.surface': '#faf3ff',
      'color.text': '#1f1029',
      'color.muted': '#67557a',
      'color.border': '#e6d5f5',
      'font.heading': 'montserrat',
      'font.headingWeight': '700',
      'font.body': 'montserrat',
      'font.size': '16',
      'space.scale': '1',
      'space.container': '1200',
      'radius.base': '28',
    },
  },
  {
    code: 'nature',
    name: 'Natureza',
    category: 'CREATIVE',
    description: 'Verde-folha e tons de terra, para turismo e causas ambientais.',
    tokens: {
      'color.primary': '#3f6212',
      'color.onPrimary': '#ffffff',
      'color.background': '#fdfdf7',
      'color.surface': '#f2f4e4',
      'color.text': '#1f2612',
      'color.muted': '#5b6347',
      'color.border': '#dbe0c4',
      'font.heading': 'playfair-display',
      'font.headingWeight': '700',
      'font.body': 'inter',
      'font.size': '16',
      'space.scale': '1.25',
      'space.container': '1200',
      'radius.base': '12',
    },
  },
  {
    code: 'night',
    name: 'Noturno',
    category: 'DARK',
    description: 'Fundo escuro com amarelo em destaque.',
    tokens: {
      'color.primary': '#fbbf24',
      'color.onPrimary': '#1c1917',
      'color.background': '#101318',
      'color.surface': '#1a1f27',
      'color.text': '#f1f3f6',
      'color.muted': '#a3acba',
      'color.border': '#323a46',
      'font.heading': 'montserrat',
      'font.headingWeight': '700',
      'font.body': 'inter',
      'font.size': '16',
      'space.scale': '1',
      'space.container': '1200',
      'radius.base': '12',
    },
  },
  {
    code: 'terminal',
    name: 'Terminal',
    category: 'DARK',
    description: 'Escuro com ciano e fonte de código, para tecnologia.',
    tokens: {
      'color.primary': '#22d3ee',
      'color.onPrimary': '#06232a',
      'color.background': '#0a0f14',
      'color.surface': '#121a22',
      'color.text': '#e6edf3',
      'color.muted': '#93a4b3',
      'color.border': '#263442',
      'font.heading': 'geist-mono',
      'font.headingWeight': '600',
      'font.body': 'geist-mono',
      'font.size': '15',
      'space.scale': '1',
      'space.container': '1200',
      'radius.base': '2',
    },
  },
];
export const sameTheme = (
  first: Record<string, unknown> | null | undefined,
  second: Record<string, unknown>,
) => !!first && THEME_TOKENS.every(({ key }) => first[key] === second[key]);

/**
 * Motivo pelo qual o valor não serve, ou null. Só passa o que pode entrar no CSS sem
 * escape.
 */
export function themeTokenError(
  definition: ThemeTokenDefinition,
  value: unknown,
): string | null {
  if (definition.kind === 'color')
    return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
      ? null
      : `${definition.label}: use uma cor no formato #1a2b3c`;
  if (definition.kind === 'choice')
    return definition.options.some((option) => option.value === value)
      ? null
      : `${definition.label}: opção desconhecida`;
  const { minimum, maximum, label, unit } = definition;
  return typeof value === 'string' &&
    /^\d+$/.test(value) &&
    Number(value) >= minimum &&
    Number(value) <= maximum
    ? null
    : `${label}: use um número inteiro entre ${minimum} e ${maximum} ${unit}`;
}

/**
 * Tema completo e seguro: opção ausente, desconhecida ou inválida fica com o valor
 * padrão.
 */
export function resolveTheme(
  tokens: Record<string, unknown> | null | undefined,
): ThemeTokens {
  return Object.fromEntries(
    THEME_TOKENS.map((definition) => {
      const value = tokens?.[definition.key];
      return [
        definition.key,
        themeTokenError(definition, value) ? definition.defaultValue : String(value),
      ];
    }),
  );
}

/**
 * Variáveis CSS que os blocos leem. Tamanhos de texto em rem: respeitam o tamanho de
 * fonte escolhido no navegador.
 */
export function themeVariables(
  tokens: Record<string, unknown> | null | undefined,
): Record<string, string> {
  const theme = resolveTheme(tokens);
  const size = (factor: number) =>
    `${Number(((Number(theme['font.size']) / 16) * factor).toFixed(4))}rem`;
  const space = (pixels: number) => `${pixels * Number(theme['space.scale'])}px`;
  return {
    '--cms-color-primary': theme['color.primary'],
    '--cms-color-on-primary': theme['color.onPrimary'],
    '--cms-color-background': theme['color.background'],
    '--cms-color-surface': theme['color.surface'],
    '--cms-color-text': theme['color.text'],
    '--cms-color-muted': theme['color.muted'],
    '--cms-color-border': theme['color.border'],
    '--cms-font-body': FONTS[theme['font.body']].family,
    '--cms-font-heading': FONTS[theme['font.heading']].family,
    '--cms-font-heading-weight': theme['font.headingWeight'],
    '--cms-font-sm': size(0.875),
    '--cms-font-md': size(1),
    '--cms-font-lg': size(1.125),
    '--cms-font-xl': size(1.5),
    '--cms-font-xxl': size(2.25),
    '--cms-space-xs': space(4),
    '--cms-space-sm': space(8),
    '--cms-space-md': space(16),
    '--cms-space-lg': space(32),
    '--cms-space-xl': space(64),
    '--cms-gap': space(16),
    '--cms-container': `${theme['space.container']}px`,
    '--cms-radius': `${theme['radius.base']}px`,
  };
}

/**
 * Claro ou escuro, pelo fundo: o navegador ajusta sozinho o texto dos campos e a barra de
 * rolagem.
 */
export const themeColorScheme = (tokens: Record<string, unknown> | null | undefined) =>
  luminance(resolveTheme(tokens)['color.background']) < 0.18 ? 'dark' : 'light';

/**
 * CSS do tema publicado. O seletor vence o `:root` dos valores padrão em qualquer ordem
 * de carregamento.
 */
export const buildThemeCss = (tokens: Record<string, unknown> | null | undefined) =>
  `html:root{${Object.entries(themeVariables(tokens))
    .map(([name, value]) => `${name}:${value}`)
    .join(';')};color-scheme:${themeColorScheme(tokens)}}`;

function luminance(color: string) {
  const [red, green, blue] = [1, 3, 5].map((start) => {
    const channel = parseInt(color.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}
export function contrastRatio(first: string, second: string) {
  const [lighter, darker] = [luminance(first), luminance(second)].sort(
    (left, right) => right - left,
  );
  return (lighter + 0.05) / (darker + 0.05);
}

const CONTRAST_PAIRS: [string, string, string][] = [
  ['color.text', 'color.background', 'O texto sobre o fundo da página'],
  ['color.text', 'color.surface', 'O texto sobre a superfície'],
  ['color.muted', 'color.background', 'O texto secundário sobre o fundo da página'],
  ['color.muted', 'color.surface', 'O texto secundário sobre a superfície'],
  ['color.primary', 'color.background', 'Os links sobre o fundo da página'],
  ['color.primary', 'color.surface', 'Os links sobre a superfície'],
  ['color.onPrimary', 'color.primary', 'O texto dos botões'],
];
/**
 * Combinações difíceis de ler (abaixo de 4,5:1, o mínimo do WCAG AA para texto). É aviso:
 * não impede publicar.
 */
export function themeContrastWarnings(
  tokens: Record<string, unknown> | null | undefined,
): { tokenKey: string; message: string }[] {
  const theme = resolveTheme(tokens);
  return CONTRAST_PAIRS.flatMap(([foreground, background, subject]) => {
    const ratio = contrastRatio(theme[foreground], theme[background]);
    return ratio >= 4.5
      ? []
      : [
          {
            tokenKey: foreground,
            message:
              `${subject}: pouco contraste (` +
              `${(Math.floor(ratio * 10) / 10).toLocaleString('pt-BR')}:1; o mínimo ` +
              'é 4,5:1)',
          },
        ];
  });
}
