// Regra do ESLint: nomes declarativos. Proíbe nomes de uma letra e abreviações em
// variáveis, parâmetros, funções, tipos, métodos e imports renomeados. Exceções
// clássicas: `i`/`j`
// como índice, `x`/`y` como
// posição e `T`/`K`/`V` em tipos genéricos.

/**
 * Abreviação (em minúsculas) -> nome sugerido. Vale para o nome inteiro ou para uma parte
 * dele (`userMsg`).
 */
const ABBREVIATIONS = {
  acc: 'accumulated',
  addr: 'address',
  arr: 'list',
  attr: 'attribute',
  attrs: 'attributes',
  bp: 'breakpoint',
  bps: 'breakpoints',
  btn: 'button',
  buf: 'buffer',
  calc: 'calculate',
  cat: 'category',
  cb: 'callback',
  cfg: 'config',
  ch: 'character',
  cmd: 'command',
  cnt: 'count',
  col: 'column',
  cols: 'columns',
  cond: 'condition',
  conds: 'conditions',
  conf: 'config',
  conn: 'connection',
  conns: 'connections',
  ctx: 'context',
  ctor: 'constructor',
  cur: 'current',
  curr: 'current',
  def: 'definition',
  defs: 'definitions',
  dir: 'directory',
  dup: 'duplicate',
  el: 'element',
  elem: 'element',
  enc: 'encoded',
  err: 'error',
  esc: 'escape',
  ev: 'event',
  evt: 'event',
  expr: 'expression',
  ext: 'extension',
  fmt: 'format',
  fn: 'callback',
  frag: 'fragment',
  frags: 'fragments',
  idx: 'index',
  img: 'image',
  impl: 'implementation',
  inst: 'installation',
  len: 'length',
  loc: 'locale',
  mgr: 'manager',
  mod: 'module',
  msg: 'message',
  norm: 'normalized',
  num: 'number',
  obj: 'object',
  opt: 'option',
  opts: 'options',
  pct: 'percent',
  pkg: 'package',
  ops: 'operations',
  pos: 'position',
  prev: 'previous',
  pwd: 'password',
  qs: 'queryString',
  rel: 'relative',
  repo: 'repository',
  req: 'request',
  res: 'response',
  sel: 'selected',
  seg: 'segment',
  snap: 'snapshot',
  snaps: 'snapshots',
  src: 'source',
  str: 'text',
  sub: 'subscription',
  subs: 'subscriptions',
  svc: 'service',
  tgt: 'target',
  tmp: 'temporary',
  tpl: 'template',
  tx: 'transaction',
  txt: 'text',
  usr: 'user',
  val: 'value',
  wf: 'workflow',
};
/**
 * Nomes de duas letras que são palavras ou siglas consagradas; os demais são recusados.
 */
const SHORT_WORDS = new Set([
  'as',
  'at',
  'by',
  'db',
  'id',
  'in',
  'ip',
  'is',
  'no',
  'of',
  'ok',
  'on',
  'or',
  'os',
  'to',
  'ui',
  'up',
  'td',
  'th',
  'tr',
]);
const GENERIC_TYPES = new Set(['T', 'K', 'V']);
const INDEX_SOURCE = new Set(['findIndex', 'findLastIndex', 'indexOf', 'lastIndexOf']);

const wordsOf = (name) =>
  name.split(/[_$]+|(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/).filter(Boolean);
const capitalize = (word) => word[0].toUpperCase() + word.slice(1);
const isFunction = (node) =>
  node.type === 'ArrowFunctionExpression' ||
  node.type === 'FunctionExpression' ||
  node.type === 'FunctionDeclaration';

/** Nome sugerido se houver abreviação, ou null. */
function expandAbbreviations(name) {
  const words = wordsOf(name);
  if (!words.some((word) => Object.hasOwn(ABBREVIATIONS, word.toLowerCase())))
    return null;
  const isConstant = name === name.toUpperCase() && name.length > 1;
  const expanded = words.map((word) =>
    Object.hasOwn(ABBREVIATIONS, word.toLowerCase())
      ? ABBREVIATIONS[word.toLowerCase()]
      : word,
  );
  if (isConstant)
    return expanded.map((word) => wordsOf(word).join('_').toUpperCase()).join('_');
  return expanded
    .map((word, i) => (i > 0 || /^[A-Z]/.test(name) ? capitalize(word) : word))
    .join('');
}

/**
 * `i`/`j`: contador de `for`, segundo parâmetro em diante de um callback ou resultado de
 * findIndex/indexOf.
 */
function isIndex(definition) {
  const { node, name } = definition;
  if (definition.type === 'Parameter')
    return isFunction(node) && node.params.indexOf(name) >= 1;
  if (definition.type !== 'Variable') return false;
  if (node.parent.parent?.type === 'ForStatement') return true;
  const callee = node.init?.type === 'CallExpression' ? node.init.callee : null;
  return callee?.type === 'MemberExpression' && INDEX_SOURCE.has(callee.property.name);
}

/**
 * `x`/`y`: coordenadas, isto é, as duas declaradas juntas ou lidas de um objeto de
 * posição (`{ x
 * }`, `event.clientX`).
 */
function isPosition(definition, variable) {
  const pair = variable.name.toLowerCase() === 'x' ? 'y' : 'x';
  if (variable.scope.set.has(pair)) return true;
  const { parent } = definition.name;
  if (parent.type === 'Property' && parent.key.name === variable.name) return true;
  return (
    definition.node.init?.type === 'MemberExpression' &&
    /[xy]$/i.test(definition.node.init.property.name ?? '')
  );
}

/**
 * O nome vem de fora (`{ ctx }` de um contrato, `import { db }`): só nomes de uma letra
 * precisam ser renomeados.
 */
function isDictatedName(definition) {
  const { parent } = definition.name;
  const property = parent.type === 'AssignmentPattern' ? parent.parent : parent;
  return (
    property.type === 'Property' &&
    property.shorthand &&
    property.parent.type === 'ObjectPattern'
  );
}

const isPlainImport = ({ type, node }) =>
  type === 'ImportBinding' &&
  node.type === 'ImportSpecifier' &&
  node.imported.name === node.local.name;

/** @type {import('eslint').Rule.RuleModule} */
export default {
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Exige nomes declarativos, sem abreviações nem nomes de uma letra',
    },
    schema: [],
    messages: {
      single:
        "'{{name}}' tem só uma letra: use um nome que diga o que o valor é (i/j só " +
        'como ' +
        'índice, x/y só como posição).',
      short: "'{{name}}' é curto demais: use um nome que diga o que o valor é.",
      abbreviation:
        "'{{name}}' é abreviado: prefira '{{suggestion}}' ou um nome mais específico.",
    },
  },
  create(context) {
    const report = (node, name, { dictated = false } = {}) => {
      const bare = name.replace(/^[_$]+/, '');
      if (!bare) return; // `_` e `__`: argumento ignorado
      if (bare.length === 1) {
        context.report({ node, messageId: 'single', data: { name } });
        return;
      }
      if (dictated) return;
      const suggestion = expandAbbreviations(bare);
      if (suggestion)
        context.report({ node, messageId: 'abbreviation', data: { name, suggestion } });
      else if (bare.length === 2 && !SHORT_WORDS.has(bare.toLowerCase()))
        context.report({ node, messageId: 'short', data: { name } });
    };

    const checkVariable = (variable) => {
      const [definition] = variable.defs;
      if (!definition || isPlainImport(definition)) return;
      const { name } = variable;
      if (/^[ij]$/.test(name) && isIndex(definition)) return;
      if (/^[xy]$/i.test(name) && isPosition(definition, variable)) return;
      if (GENERIC_TYPES.has(name) && definition.node.type === 'TSTypeParameter') return;
      report(definition.name, name, { dictated: isDictatedName(definition) });
    };

    // Chaves de objetos e tipos só não podem ter uma letra: nomes maiores costumam vir de
    // APIs e colunas.
    const checkKey = (node) => {
      if (
        node.computed ||
        node.key?.type !== 'Identifier' ||
        node.key.name.length > 1 ||
        /^[xy]$/i.test(node.key.name)
      )
        return;
      if (node.parent.type !== 'ObjectPattern') report(node.key, node.key.name);
    };

    return {
      'Program:exit'() {
        const scopes = [...context.sourceCode.scopeManager.scopes];
        const seen = new Set();
        for (const scope of scopes) {
          for (const variable of scope.variables) {
            const identifier = variable.defs[0]?.name;
            // a classe aparece em dois escopos
            if (!identifier || seen.has(identifier)) continue;
            seen.add(identifier);
            checkVariable(variable);
          }
        }
      },
      Property: checkKey,
      TSPropertySignature: checkKey,
      PropertyDefinition: checkKey,
      MethodDefinition(node) {
        if (!node.computed && node.key.type === 'Identifier')
          report(node.key, node.key.name);
      },
    };
  },
};
