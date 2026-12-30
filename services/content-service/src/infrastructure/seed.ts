import { Logger } from '@nestjs/common';
import { and, eq, ne } from 'drizzle-orm';
import { envList, env, newId, withFieldOrder } from '@cms/service-kit';
import { DEFAULT_BREAKPOINTS } from '@cms/layout-engine';
import type { FragmentsService } from '#application/fragments.service.js';
import { KINDS } from '#application/kinds.js';
import type { PagesService } from '#application/pages.service.js';
import type { ThemesService } from '#application/themes.service.js';
import type { VersionsService } from '#application/versions.service.js';
import { SHARED_BLOCK_TYPES } from './core-blocks.js';
import { schema, type ContentDb } from './db.js';

const textProperty = (title: string) => ({
  type: 'string',
  title,
  'x-translatable': true,
});

/**
 * Blocos do core. Blocos de plugins são registrados pelo plugin-service na instalação.
 */
export const CORE_BLOCK_TYPES: (typeof schema.blockType.$inferInsert)[] = [
  {
    code: 'SECTION',
    name: 'Seção',
    category: 'LAYOUT',
    isContainer: true,
    rendererKey: 'core/section',
    icon: 'layout',
    propsSchema: {
      type: 'object',
      properties: {
        width: {
          type: 'string',
          enum: ['FULL', 'CONTAINED'],
          default: 'CONTAINED',
          title: 'Largura',
        },
        spacing: {
          type: 'string',
          enum: ['NONE', 'SM', 'MD', 'LG'],
          default: 'MD',
          title: 'Espaçamento',
        },
        background: {
          type: 'string',
          enum: ['NONE', 'SURFACE', 'PRIMARY'],
          default: 'NONE',
          title: 'Fundo',
        },
      },
    },
    defaultProps: { width: 'CONTAINED', spacing: 'MD', background: 'NONE' },
  },
  {
    code: 'HEADING',
    name: 'Título',
    category: 'CONTENT',
    rendererKey: 'core/heading',
    icon: 'heading',
    propsSchema: {
      type: 'object',
      required: ['text'],
      properties: {
        text: textProperty('Texto'),
        level: {
          type: 'integer',
          minimum: 1,
          maximum: 4,
          default: 2,
          title: 'Nível',
          'x-ui': {
            widget: 'segmented',
            labels: { 1: 'H1', 2: 'H2', 3: 'H3', 4: 'H4' },
            help:
              'H1 é o título da página (use só um). H2 abre uma parte do texto; H3 ' +
              'e H4 dividem ' +
              'essa parte.',
          },
        },
      },
    },
    defaultProps: { text: 'Novo título', level: 2 },
  },
  {
    code: 'RICH_TEXT',
    name: 'Texto',
    category: 'CONTENT',
    rendererKey: 'core/rich-text',
    icon: 'text',
    propsSchema: {
      type: 'object',
      properties: {
        text: {
          ...textProperty('Texto'),
          format: 'textarea',
          'x-ui': { help: 'Deixe uma linha em branco para começar outro parágrafo.' },
        },
      },
    },
    defaultProps: { text: 'Escreva aqui.' },
  },
  {
    code: 'IMAGE',
    name: 'Imagem',
    category: 'MEDIA',
    rendererKey: 'core/image',
    icon: 'image',
    propsSchema: {
      type: 'object',
      required: ['src'],
      properties: {
        src: { type: 'string', title: 'Imagem', 'x-ui': { widget: 'image' } },
        alt: {
          ...textProperty('Descrição da imagem'),
          'x-ui': {
            help:
              'Lida em voz alta para quem não enxerga a imagem. Deixe vazio se ela ' +
              'for só ' +
              'decorativa.',
          },
        },
        aspectRatio: {
          type: 'string',
          enum: ['AUTO', '16/9', '4/3', '1/1'],
          default: 'AUTO',
          title: 'Proporção',
          'x-ui': {
            labels: { AUTO: 'Original', '16/9': '16:9', '4/3': '4:3', '1/1': '1:1' },
          },
        },
      },
    },
    defaultProps: { src: '', alt: '', aspectRatio: 'AUTO' },
  },
  {
    code: 'BUTTON',
    name: 'Botão',
    category: 'CONTENT',
    rendererKey: 'core/button',
    icon: 'pointer',
    propsSchema: {
      type: 'object',
      required: ['label', 'href'],
      properties: {
        label: textProperty('Texto'),
        href: { type: 'string', title: 'Leva para', 'x-ui': { widget: 'link' } },
        variant: {
          type: 'string',
          enum: ['PRIMARY', 'SECONDARY'],
          default: 'PRIMARY',
          title: 'Estilo',
        },
      },
    },
    defaultProps: { label: 'Saiba mais', href: '/', variant: 'PRIMARY' },
  },
  {
    code: 'NAV_BAR',
    name: 'Barra de navegação',
    category: 'NAV',
    rendererKey: 'core/nav-bar',
    icon: 'menu',
    propsSchema: {
      type: 'object',
      properties: {
        brandImage: {
          type: 'string',
          title: 'Imagem da marca',
          'x-ui': { widget: 'image' },
        },
        brandSize: {
          type: 'string',
          enum: ['SM', 'MD', 'LG'],
          default: 'MD',
          title: 'Tamanho da imagem',
          'x-ui': {
            labels: { SM: 'Pequena', MD: 'Média', LG: 'Grande' },
            showWhen: 'brandImage',
          },
        },
        brand: {
          ...textProperty('Nome da marca'),
          'x-ui': { help: 'Com uma imagem, também a descreve para quem não a enxerga.' },
        },
        showBrandName: {
          type: 'boolean',
          default: false,
          title: 'Mostrar o nome ao lado da imagem',
          'x-ui': { showWhen: 'brandImage' },
        },
        brandHref: {
          type: 'string',
          title: 'A marca leva para',
          default: '/',
          'x-ui': { widget: 'link' },
        },
        links: {
          ...textProperty('Itens do menu'),
          format: 'textarea',
          'x-ui': { widget: 'links' },
        },
        align: {
          type: 'string',
          enum: ['SPACE_BETWEEN', 'START', 'CENTER', 'END'],
          default: 'SPACE_BETWEEN',
          title: 'Alinhamento',
        },
      },
    },
    defaultProps: {
      brand: 'Meu site',
      brandHref: '/',
      links: 'Início | /\nCursos | /cursos',
      align: 'SPACE_BETWEEN',
    },
  },
  {
    code: 'SLOT',
    name: 'Área livre do template',
    category: 'LAYOUT',
    isContainer: true,
    rendererKey: 'core/slot',
    icon: 'square-dashed',
    propsSchema: {
      type: 'object',
      properties: {
        slotKey: { type: 'string' },
        label: { type: 'string' },
        allow: { type: 'array', items: { type: 'string' } },
      },
    },
    defaultProps: {},
  },
  {
    code: 'FRAGMENT_REF',
    name: 'Fragmento',
    category: 'LAYOUT',
    rendererKey: 'core/fragment-ref',
    icon: 'puzzle',
    propsSchema: {
      type: 'object',
      properties: {
        fragmentCode: {
          type: 'string',
          title: 'Fragmento',
          'x-ui': { widget: 'fragment' },
        },
      },
    },
    defaultProps: {},
  },
];

/**
 * Dados iniciais idempotentes: site, idioma, breakpoints, blocos do core e a home
 * publicada.
 */
export async function seed(
  db: ContentDb,
  pages: PagesService,
  versions: VersionsService,
  fragments: FragmentsService,
  themes: ThemesService,
) {
  const log = new Logger('Seed');
  for (const coreBlock of [...CORE_BLOCK_TYPES, ...SHARED_BLOCK_TYPES]) {
    const blockType = {
      ...coreBlock,
      propsSchema: withFieldOrder(coreBlock.propsSchema),
    };
    await db
      .insert(schema.blockType)
      .values(blockType)
      .onConflictDoUpdate({ target: schema.blockType.code, set: blockType });
  }
  // a newsletter virou plugin: o bloco só volta ao editor quando ele é instalado
  await db
    .update(schema.blockType)
    .set({ isEnabled: false })
    .where(
      and(
        eq(schema.blockType.code, 'NEWSLETTER'),
        ne(schema.blockType.rendererKey, 'cms.newsletter/newsletter'),
      ),
    );
  const existing = await db.select({ id: schema.site.id }).from(schema.site).limit(1);
  if (existing.length) {
    await ensureLayoutFragments(existing[0].id, versions, fragments);
    await ensureDefaultTheme(existing[0].id, versions, themes);
    return;
  }

  const siteId = newId();
  const locale = env('SITE_DEFAULT_LOCALE', 'pt-BR');
  await db.transaction(async (transaction) => {
    await transaction
      .insert(schema.locale)
      .values([
        { code: 'pt-BR', name: 'Português (Brasil)' },
        { code: 'en', name: 'English' },
        { code: 'es', name: 'Español' },
      ])
      .onConflictDoNothing();
    await transaction.insert(schema.site).values({
      id: siteId,
      code: 'default',
      name: env('SITE_NAME', 'Meu site'),
      defaultLocale: locale,
      createdBy: 'seed',
    });
    const hosts = envList('SITE_HOSTNAMES', 'localhost');
    await transaction.insert(schema.siteDomain).values(
      hosts.map((host, i) => ({
        id: newId(),
        siteId,
        hostname: host.toLowerCase(),
        isPrimary: i === 0,
        forceHttps: false,
      })),
    );
    await transaction
      .insert(schema.siteLocale)
      .values({ siteId, locale, urlPrefix: null });
    await transaction.insert(schema.breakpoint).values(
      DEFAULT_BREAKPOINTS.map((breakpoint) => ({
        siteId,
        code: breakpoint.code,
        minWidthPx: breakpoint.minWidthPx,
        gridColumns: breakpoint.gridColumns,
        containerMaxPx: breakpoint.containerMaxPx ?? null,
      })),
    );
  });

  const home = await pages.create({
    siteId,
    pageType: 'HOME',
    title: 'Início',
    locale,
    slug: '',
    actor: 'seed',
    initialTree: [
      {
        id: '',
        type: 'SECTION',
        props: { width: 'CONTAINED', spacing: 'LG', background: 'SURFACE' },
        children: [
          {
            id: '',
            type: 'HEADING',
            props: { text: 'Bem-vindo ao seu novo site', level: 1 },
          },
          {
            id: '',
            type: 'RICH_TEXT',
            props: {
              text:
                'Esta página foi criada automaticamente. Edite-a no painel ' +
                'administrativo.\n\nInstale o plugin "Cursos" na Loja de plugins ' +
                'para publicar ' +
                'a listagem e o detalhe dos cursos.',
            },
          },
          {
            id: '',
            type: 'BUTTON',
            props: { label: 'Ver cursos', href: '/cursos', variant: 'PRIMARY' },
          },
        ],
      },
    ],
  });
  await versions.publish(KINDS.PAGE, home.draftVersionId, {
    changeNote: 'Página inicial criada no seed',
    actor: 'seed',
  });
  await ensureLayoutFragments(siteId, versions, fragments);
  await ensureDefaultTheme(siteId, versions, themes);
  log.log(`Site inicial criado (${siteId}) com a home publicada`);
}

/**
 * Tema "Padrão", com os mesmos valores que o site já usa: nada muda no visual até alguém
 * editar.
 * Idempotente.
 */
async function ensureDefaultTheme(
  siteId: string,
  versions: VersionsService,
  themes: ThemesService,
) {
  const existing = await themes.list(siteId);
  if (existing.some((view) => view.theme.isDefault)) return;
  const theme =
    existing.find((view) => view.published ?? view.draft) ??
    (await themes.create(siteId, 'Padrão', undefined, 'seed'));
  if (!theme.published)
    await versions.publish(KINDS.THEME, theme.draft!.id, {
      changeNote: 'Criado no seed',
      actor: 'seed',
    });
  await themes.activate(theme.theme.id, 'seed');
}

/** Cabeçalho e rodapé editáveis (fragmentos). Idempotente: só cria o que faltar. */
async function ensureLayoutFragments(
  siteId: string,
  versions: VersionsService,
  fragments: FragmentsService,
) {
  const existing = new Set(
    (await fragments.list(siteId)).map((view) => view.fragment.code),
  );
  const siteName = env('SITE_NAME', 'Meu site');
  const definitions = [
    {
      code: 'header',
      name: 'Cabeçalho',
      placement: { slot: 'header' as const, scope: 'ALL' as const },
      tree: [
        {
          id: '',
          type: 'SECTION',
          props: { width: 'CONTAINED', spacing: 'SM', background: 'SURFACE' },
          children: [
            {
              id: '',
              type: 'NAV_BAR',
              props: {
                brand: siteName,
                brandHref: '/',
                links: 'Início | /\nCursos | /cursos',
                align: 'SPACE_BETWEEN',
              },
            },
          ],
        },
      ],
    },
    {
      code: 'footer',
      name: 'Rodapé',
      placement: { slot: 'footer' as const, scope: 'ALL' as const },
      tree: [
        {
          id: '',
          type: 'SECTION',
          props: { width: 'CONTAINED', spacing: 'MD', background: 'NONE' },
          children: [
            {
              id: '',
              type: 'RICH_TEXT',
              props: {
                text:
                  `© ${new Date().getFullYear()} ${siteName}. Todos os direitos ` +
                  'reservados.',
              },
            },
          ],
        },
      ],
    },
  ];
  for (const definition of definitions) {
    if (existing.has(definition.code)) continue;
    const created = await fragments.create(
      siteId,
      definition.code,
      definition.name,
      definition.placement,
      'seed',
      definition.tree,
    );
    await versions.publish(KINDS.FRAGMENT, created.draftVersionId, {
      changeNote: 'Criado no seed',
      actor: 'seed',
    });
  }
}
