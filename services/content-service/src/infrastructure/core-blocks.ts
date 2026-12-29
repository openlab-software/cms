import type { schema } from './db.js';

type BlockTypeInsert = typeof schema.blockType.$inferInsert;
type Property = Record<string, unknown>;
type Properties = Record<string, Property>;

/*
 * Blocos do core desenhados por @cms/blocks (o mesmo componente no site e no editor).
 * Aqui ficam o nome, o formulário e o conteúdo inicial. Para criar um: o componente em
 * packages/blocks (e em `coreBlocks`), a definição aqui e o ícone em
 * apps/admin/src/editor/blockIcons.ts.
 */

const text = (title: string, help?: string): Property => ({
  type: 'string',
  title,
  'x-translatable': true,
  ...(help ? { 'x-ui': { help } } : {}),
});
const area = (title: string, help?: string): Property => ({
  ...text(title, help),
  format: 'textarea',
});
const widget = (name: string, title: string, help?: string): Property => ({
  type: 'string',
  title,
  'x-ui': { widget: name, ...(help ? { help } : {}) },
});
const image = (title = 'Imagem') => widget('image', title);
const link = (title = 'Leva para') => widget('link', title);
const icon = () => widget('icon', 'Ícone');
/** Texto alternativo: só faz falta quando há imagem. */
const imageAlt = (): Property => ({
  ...text('Descrição da imagem'),
  'x-ui': { showWhen: 'image', help: 'Lida em voz alta para quem não enxerga a imagem.' },
});
const choice = (title: string, labels: Record<string, string>): Property => ({
  type: 'string',
  title,
  enum: Object.keys(labels),
  default: Object.keys(labels)[0],
  'x-ui': { labels },
});
const toggle = (title: string, initial = false, help?: string): Property => ({
  type: 'boolean',
  title,
  default: initial,
  ...(help ? { 'x-ui': { help } } : {}),
});
const columns = (initial: number, maximum = 4): Property => ({
  type: 'integer',
  title: 'Colunas',
  minimum: 1,
  maximum,
  default: initial,
  'x-ui': {
    widget: 'segmented',
    help: 'No máximo. Em telas estreitas o bloco usa menos.',
  },
});
/** Lista de itens iguais; `itemLabel` completa o botão "Adicionar …". */
const items = (title: string, itemLabel: string, properties: Properties): Property => ({
  type: 'array',
  title,
  'x-translatable': true,
  'x-ui': { itemLabel },
  items: { type: 'object', properties },
});

const head = (): Properties => ({
  title: text('Título'),
  text: area('Texto de abertura'),
});
const twoButtons = (): Properties => ({
  buttonLabel: text('Texto do botão'),
  buttonHref: {
    ...link('O botão leva para'),
    'x-ui': { widget: 'link', showWhen: 'buttonLabel' },
  },
  secondLabel: text('Texto do segundo botão'),
  secondHref: {
    ...link('O segundo botão leva para'),
    'x-ui': { widget: 'link', showWhen: 'secondLabel' },
  },
});
const RATIOS = { '16/9': '16:9', '4/3': '4:3', '1/1': '1:1', AUTO: 'Original' };

const block = (
  code: string,
  name: string,
  category: BlockTypeInsert['category'],
  iconName: string,
  properties: Properties,
  defaultProps: Record<string, unknown> = {},
  more: Partial<BlockTypeInsert> = {},
): BlockTypeInsert => ({
  code,
  name,
  category,
  icon: iconName,
  isContainer: false,
  rendererKey: `core/${code.toLowerCase().replace(/_/g, '-')}`,
  propsSchema: { type: 'object', properties },
  defaultProps: {
    ...Object.fromEntries(
      Object.entries(properties)
        .filter(([, property]) => property.default !== undefined)
        .map(([key, property]) => [key, property.default]),
    ),
    ...defaultProps,
  },
  ...more,
});
const three = <Item>(build: (position: number) => Item) => [1, 2, 3].map(build);

const LAYOUT = [
  block(
    'BOX',
    'Caixa',
    'LAYOUT',
    'square',
    {
      look: choice('Aparência', {
        SURFACE: 'Fundo suave',
        OUTLINE: 'Contorno',
        PRIMARY: 'Cor principal',
      }),
      padding: choice('Respiro interno', { MD: 'Médio', SM: 'Pequeno', LG: 'Grande' }),
    },
    {},
    { isContainer: true },
  ),
  block('SPACER', 'Espaço', 'LAYOUT', 'spacer', {
    size: choice('Altura', { MD: 'Média', SM: 'Pequena', LG: 'Grande', XL: 'Enorme' }),
  }),
  block('DIVIDER', 'Divisor', 'LAYOUT', 'divider', {
    look: choice('Aparência', {
      SOLID: 'Linha',
      DASHED: 'Tracejada',
      STRONG: 'Linha forte',
      SHORT: 'Traço curto no centro',
    }),
  }),
];

const SHOWCASE = [
  block(
    'HERO',
    'Abertura',
    'SHOWCASE',
    'hero',
    {
      title: text('Título'),
      text: area('Texto'),
      image: image(),
      look: {
        ...choice('Posição da imagem', { SIDE: 'Ao lado', COVER: 'Ao fundo' }),
        'x-ui': { labels: { SIDE: 'Ao lado', COVER: 'Ao fundo' }, showWhen: 'image' },
      },
      imageAlt: imageAlt(),
      ...twoButtons(),
      isPageTitle: toggle(
        'É o título da página',
        true,
        'Desligue se a página já tem outro título principal (H1).',
      ),
    },
    {
      title: 'Uma frase forte que resume a sua proposta',
      text: 'Explique em duas ou três linhas o que você oferece.',
      buttonLabel: 'Começar agora',
      buttonHref: '/',
    },
  ),
  block(
    'CALL_TO_ACTION',
    'Chamada para ação',
    'SHOWCASE',
    'megaphone',
    {
      title: text('Título'),
      text: area('Texto'),
      ...twoButtons(),
      tone: choice('Fundo', { PRIMARY: 'Cor principal', SURFACE: 'Suave' }),
      align: choice('Alinhamento', { CENTER: 'Centro', START: 'Lado a lado' }),
    },
    {
      title: 'Pronto para começar?',
      text: 'Diga o que a pessoa ganha ao clicar.',
      buttonLabel: 'Fale com a gente',
      buttonHref: '/',
    },
  ),
  block(
    'IMAGE_TEXT',
    'Imagem com texto',
    'SHOWCASE',
    'image-text',
    {
      image: image(),
      imageAlt: imageAlt(),
      ratio: choice('Proporção da imagem', { ...RATIOS }),
      side: choice('Imagem', { LEFT: 'À esquerda', RIGHT: 'À direita' }),
      title: text('Título'),
      text: area('Texto', 'Deixe uma linha em branco para começar outro parágrafo.'),
      ...twoButtons(),
    },
    { title: 'Conte uma parte da história', text: 'Escreva aqui.', ratio: '4/3' },
  ),
  block(
    'FEATURES',
    'Vantagens',
    'SHOWCASE',
    'sparkles',
    {
      ...head(),
      columns: columns(3),
      items: items('Vantagens', 'vantagem', {
        icon: icon(),
        title: text('Título'),
        text: area('Texto'),
      }),
    },
    {
      items: ['zap', 'shield', 'support'].map((name, i) => ({
        icon: name,
        title: `Vantagem ${i + 1}`,
        text: 'Explique em uma frase.',
      })),
    },
  ),
  block(
    'CARDS',
    'Cartões',
    'SHOWCASE',
    'cards',
    {
      ...head(),
      columns: columns(3),
      items: items('Cartões', 'cartão', {
        image: image(),
        title: text('Título'),
        text: area('Texto'),
        href: link(),
        linkLabel: { ...text('Texto do link'), 'x-ui': { showWhen: 'href' } },
      }),
    },
    {
      items: three((position) => ({
        image: '',
        title: `Cartão ${position}`,
        text: 'Descreva este item.',
        href: '',
        linkLabel: 'Saiba mais',
      })),
    },
  ),
  block(
    'STEPS',
    'Passo a passo',
    'SHOWCASE',
    'steps',
    {
      ...head(),
      items: items('Passos', 'passo', { title: text('Título'), text: area('Texto') }),
    },
    {
      title: 'Como funciona',
      items: three((position) => ({
        title: `Passo ${position}`,
        text: 'Diga o que acontece aqui.',
      })),
    },
  ),
  block(
    'STATS',
    'Números',
    'SHOWCASE',
    'stats',
    {
      ...head(),
      items: items('Números', 'número', {
        value: text('Número', 'Com o sinal, se tiver: +500, 98%, R$ 2 mi.'),
        label: text('O que ele mede'),
      }),
    },
    { items: three((position) => ({ value: '00', label: `Medida ${position}` })) },
  ),
  block(
    'TESTIMONIALS',
    'Depoimentos',
    'SHOWCASE',
    'testimonials',
    {
      ...head(),
      columns: columns(3, 3),
      items: items('Depoimentos', 'depoimento', {
        name: text('Nome'),
        role: text('Cargo ou empresa'),
        text: area('Depoimento'),
        photo: image('Foto'),
      }),
    },
    {
      items: three((position) => ({
        name: `Nome da pessoa ${position}`,
        role: 'Cargo ou empresa',
        text: 'Cole aqui o que a pessoa disse.',
        photo: '',
      })),
    },
  ),
  block(
    'PRICING',
    'Planos e preços',
    'SHOWCASE',
    'pricing',
    {
      ...head(),
      items: items('Planos', 'plano', {
        name: text('Nome'),
        price: text('Preço'),
        period: text('Período'),
        text: text('Para quem é'),
        features: area('O que inclui', 'Um item por linha.'),
        buttonLabel: text('Texto do botão'),
        buttonHref: {
          ...link('O botão leva para'),
          'x-ui': { widget: 'link', showWhen: 'buttonLabel' },
        },
        isFeatured: toggle('Destacar este plano'),
        featuredLabel: {
          ...text('Selo do destaque'),
          'x-ui': { showWhen: 'isFeatured' },
        },
      }),
    },
    {
      items: three((position) => ({
        name: `Plano ${position}`,
        price: 'R$ 00',
        period: 'por mês',
        text: '',
        features: 'Primeiro item\nSegundo item\nTerceiro item',
        buttonLabel: 'Escolher',
        buttonHref: '/',
        isFeatured: position === 2,
        featuredLabel: '',
      })),
    },
  ),
  block(
    'TEAM',
    'Equipe',
    'SHOWCASE',
    'users',
    {
      ...head(),
      columns: columns(4, 5),
      items: items('Pessoas', 'pessoa', {
        name: text('Nome'),
        role: text('Cargo'),
        photo: image('Foto'),
        text: area('Apresentação'),
      }),
    },
    {
      items: three((position) => ({
        name: `Pessoa ${position}`,
        role: 'Cargo',
        photo: '',
        text: '',
      })),
    },
  ),
  block(
    'COUNTDOWN',
    'Contagem regressiva',
    'SHOWCASE',
    'timer',
    {
      ...head(),
      date: { type: 'string', format: 'date-time', title: 'Até quando' },
      endText: text('Texto quando acabar'),
    },
    { title: 'Falta pouco', date: '', endText: 'O prazo terminou.' },
    { hydrate: 'visible' },
  ),
];

const CONTENT = [
  block(
    'QUOTE',
    'Citação',
    'CONTENT',
    'quote',
    { text: area('Citação'), author: text('Quem disse'), role: text('Cargo ou obra') },
    { text: 'Escreva a citação aqui.' },
  ),
  block(
    'FAQ',
    'Perguntas frequentes',
    'CONTENT',
    'faq',
    {
      ...head(),
      items: items('Perguntas', 'pergunta', {
        question: text('Pergunta'),
        answer: area('Resposta'),
      }),
      openFirst: toggle('Começar com a primeira aberta'),
    },
    {
      title: 'Perguntas frequentes',
      items: three((position) => ({
        question: `Pergunta ${position}`,
        answer: 'Escreva a resposta.',
      })),
    },
  ),
  block(
    'TABS',
    'Abas',
    'CONTENT',
    'tabs',
    {
      ...head(),
      items: items('Abas', 'aba', { title: text('Nome da aba'), text: area('Conteúdo') }),
    },
    {
      items: three((position) => ({
        title: `Aba ${position}`,
        text: `Conteúdo da aba ${position}.`,
      })),
    },
    { hydrate: 'visible' },
  ),
  block(
    'TABLE',
    'Tabela',
    'CONTENT',
    'table',
    {
      caption: text('Título da tabela'),
      rows: area('Linhas', 'Uma por linha, com as colunas separadas por | (barra).'),
      hasHeader: toggle('A primeira linha é o cabeçalho', true),
    },
    {
      rows: 'Item | Detalhe | Valor\nPrimeiro | Descrição | 00\nSegundo | Descrição | 00',
    },
  ),
  block(
    'CHECKLIST',
    'Lista',
    'CONTENT',
    'checklist',
    {
      ...head(),
      lines: area('Itens', 'Um por linha.'),
      marker: choice('Marcador', {
        CHECK: 'Confirmado',
        BULLET: 'Ponto',
        NUMBER: 'Número',
      }),
    },
    { lines: 'Primeiro item\nSegundo item\nTerceiro item' },
  ),
  block(
    'CALLOUT',
    'Aviso',
    'CONTENT',
    'info',
    {
      tone: choice('Tipo', {
        INFO: 'Informação',
        WARNING: 'Atenção',
        SUCCESS: 'Sucesso',
      }),
      title: text('Título'),
      text: area('Texto'),
    },
    { title: 'Importante', text: 'Escreva o aviso aqui.' },
  ),
  block(
    'TIMELINE',
    'Linha do tempo',
    'CONTENT',
    'timeline',
    {
      ...head(),
      items: items('Momentos', 'momento', {
        date: text('Data ou ano'),
        title: text('Título'),
        text: area('Texto'),
      }),
    },
    {
      items: three((position) => ({
        date: 'Ano',
        title: `Momento ${position}`,
        text: 'Conte o que aconteceu.',
      })),
    },
  ),
];

const pictures = () =>
  items('Imagens', 'imagem', {
    image: image(),
    alt: text('Descrição da imagem', 'Lida em voz alta para quem não enxerga a imagem.'),
    caption: text('Legenda'),
  });
const MEDIA = [
  block(
    'GALLERY',
    'Galeria',
    'MEDIA',
    'gallery',
    {
      ...head(),
      items: pictures(),
      columns: columns(3, 6),
      ratio: choice('Proporção', { ...RATIOS }),
    },
    { items: [], ratio: '1/1' },
  ),
  block(
    'CAROUSEL',
    'Carrossel',
    'MEDIA',
    'carousel',
    { ...head(), items: pictures(), ratio: choice('Proporção', { ...RATIOS }) },
    { items: [] },
  ),
  block(
    'LOGOS',
    'Logos',
    'MEDIA',
    'logos',
    {
      ...head(),
      items: items('Logos', 'logo', {
        image: image('Logo'),
        name: text('Nome da marca'),
        href: link(),
      }),
      isGray: toggle('Mostrar em tons de cinza'),
    },
    { items: [] },
  ),
  block('VIDEO', 'Vídeo', 'MEDIA', 'video', {
    url: {
      type: 'string',
      title: 'Endereço do vídeo',
      'x-ui': { help: 'Do YouTube, do Vimeo ou de um arquivo .mp4.' },
    },
    caption: text('Legenda'),
    ratio: choice('Proporção', {
      '16/9': '16:9',
      '4/3': '4:3',
      '1/1': '1:1',
      '9/16': 'Vertical',
    }),
  }),
  block('MAP', 'Mapa', 'MEDIA', 'map', {
    address: {
      type: 'string',
      title: 'Endereço',
      'x-ui': { help: 'Rua, número e cidade. O mapa vem do Google Maps.' },
    },
    height: choice('Altura', { MD: 'Média', SM: 'Pequena', LG: 'Grande' }),
  }),
];

const NAV = [
  block(
    'BUTTON_GROUP',
    'Grupo de botões',
    'NAV',
    'buttons',
    {
      items: items('Botões', 'botão', {
        label: text('Texto'),
        href: link(),
        variant: choice('Estilo', { PRIMARY: 'Principal', SECONDARY: 'Secundário' }),
      }),
      align: choice('Alinhamento', { START: 'Início', CENTER: 'Centro', END: 'Fim' }),
    },
    {
      items: [
        { label: 'Primeiro botão', href: '/', variant: 'PRIMARY' },
        { label: 'Segundo botão', href: '/', variant: 'SECONDARY' },
      ],
    },
  ),
  block(
    'LINK_LIST',
    'Lista de links',
    'NAV',
    'links',
    {
      title: text('Título'),
      links: { ...area('Links'), 'x-ui': { widget: 'links' } },
      direction: choice('Direção', { COLUMN: 'Um embaixo do outro', ROW: 'Lado a lado' }),
    },
    { title: 'Links', links: 'Início | /' },
  ),
  block(
    'SOCIAL_LINKS',
    'Redes sociais',
    'NAV',
    'share',
    {
      title: text('Título'),
      items: items('Perfis', 'perfil', {
        network: choice('Rede', {
          INSTAGRAM: 'Instagram',
          FACEBOOK: 'Facebook',
          YOUTUBE: 'YouTube',
          LINKEDIN: 'LinkedIn',
          TIKTOK: 'TikTok',
          X: 'X',
          THREADS: 'Threads',
          PINTEREST: 'Pinterest',
          TELEGRAM: 'Telegram',
          GITHUB: 'GitHub',
        }),
        href: { type: 'string', title: 'Endereço do perfil', format: 'uri' },
      }),
    },
    { items: [{ network: 'INSTAGRAM', href: '' }] },
  ),
];

const FORM = [
  block(
    'CONTACT',
    'Contato',
    'FORM',
    'contact',
    {
      ...head(),
      address: area('Endereço'),
      phone: { type: 'string', title: 'Telefone' },
      email: { type: 'string', title: 'E-mail' },
      hours: area('Horário de atendimento'),
    },
    {
      title: 'Fale com a gente',
      address: 'Rua, número\nCidade, estado',
      hours: 'Segunda a sexta, das 9h às 18h',
    },
  ),
  block(
    'WHATSAPP',
    'WhatsApp',
    'FORM',
    'whatsapp',
    {
      phone: { type: 'string', title: 'Número', 'x-ui': { help: 'Com DDD.' } },
      label: text('Texto do botão'),
      message: area('Mensagem que já vem escrita'),
      isFloating: toggle(
        'Flutuar no canto da tela',
        false,
        'No site, o botão acompanha a rolagem. No editor ele fica no lugar.',
      ),
    },
    { phone: '', label: 'Fale pelo WhatsApp' },
  ),
  block(
    'NEWSLETTER',
    'Newsletter',
    'FORM',
    'newsletter',
    {
      ...head(),
      asksName: toggle('Pedir o nome também'),
      buttonLabel: text('Texto do botão'),
      consentText: area('Texto do aceite', 'A pessoa precisa marcar para assinar.'),
      successText: area('Mensagem depois de assinar'),
    },
    {
      title: 'Receba as novidades',
      buttonLabel: 'Assinar',
      consentText: 'Aceito receber mensagens por e-mail. Posso cancelar quando quiser.',
      successText: 'Quase lá! Confirme a inscrição pelo e-mail que enviamos.',
    },
    { hydrate: 'visible' },
  ),
];

export const SHARED_BLOCK_TYPES: BlockTypeInsert[] = [
  ...LAYOUT,
  ...SHOWCASE,
  ...CONTENT,
  ...MEDIA,
  ...NAV,
  ...FORM,
];
