import type { LucideIcon } from 'lucide-react';
import {
  ArrowDown,
  ArrowUp,
  ClipboardPaste,
  Columns3,
  Copy,
  CopyPlus,
  CornerLeftUp,
  Eye,
  EyeOff,
  Group,
  Keyboard,
  Lock,
  LockOpen,
  Maximize,
  PanelsLeftRight,
  Pencil,
  Redo2,
  Rows3,
  Save,
  Scan,
  Scissors,
  Search,
  SquareDashedMousePointer,
  TextCursorInput,
  Trash2,
  Undo2,
  Ungroup,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { createContext, useContext } from 'react';
import type { BlockLayout, BlockNode, BlockType } from '@/lib/api';
import { blockElement, textsOf } from './blockText';
import { animate } from './DragLayer';
import { placeBlock } from './placement';
import { columnsOf } from './responsive';
import { createNode, ROOT, useEditor } from './store';
import { find, locate, pathTo, topMost } from './tree';

/*
 * Ações do editor. Teclado, menu do botão direito, busca de ações e lista de atalhos leem
 * daqui: uma ação nova aparece em todos.
 */
export interface CommandScope {
  types: Map<string, BlockType>;
  editable: boolean;
  togglePanels: () => void;
  saveNow: () => void;
  openActions: () => void;
  openShortcuts: () => void;
}
export interface Command {
  id: string;
  label: string;
  group: 'Editar' | 'Organizar' | 'Selecionar' | 'Ver';
  icon: LucideIcon;
  /** Como "Mod+Shift+G"; Mod é Ctrl, ou ⌘ no Mac. */
  keys?: string;
  danger?: boolean;
  isAvailable: (scope: CommandScope) => boolean;
  run: (scope: CommandScope) => void;
}

const Scope = createContext<CommandScope | null>(null);
export const CommandScopeProvider = Scope.Provider;
export const useCommandScope = () => useContext(Scope)!;

const state = () => useEditor.getState();

/** Blocos escolhidos, sem os que já vão dentro de outro. */
export const chosen = () => {
  const { doc, selection } = state();
  return doc ? topMost(doc.tree, selection) : [];
};
const only = () => {
  const nodes = chosen();
  return nodes.length === 1 ? nodes[0] : undefined;
};
const idsOf = (nodes: BlockNode[]) => nodes.map((node) => node.id);
const isContainerIn =
  ({ types }: CommandScope) =>
  (node: BlockNode) =>
    !!types.get(node.type)?.isContainer;
/** Os escolhidos dividem o mesmo contêiner? */
const areSiblings = (nodes: BlockNode[]) => {
  const { doc } = state();
  return new Set(nodes.map((node) => locate(doc!.tree, node.id)!.parentId)).size === 1;
};

/** Traz o bloco para a parte visível do canvas, depois que ele for desenhado. */
export const reveal = (id: string | null) =>
  requestAnimationFrame(() => {
    if (id) blockElement(id)?.scrollIntoView({ block: 'nearest' });
  });

/**
 * Bloco novo: dentro do contêiner selecionado; com outro bloco selecionado, logo depois
 * dele; senão, no fim da página.
 */
export function addBlock(blockType: BlockType, types: Map<string, BlockType>) {
  const { doc, selected, insert } = state();
  const node = doc && selected ? find(doc.tree, selected) : undefined;
  const at = node && locate(doc!.tree, node.id);
  if (node && types.get(node.type)?.isContainer)
    insert(blockType, node.id, node.children?.length ?? 0);
  else if (at) insert(blockType, at.parentId, at.index + 1);
  else insert(blockType, ROOT, doc?.tree.length ?? 0);
  reveal(state().selected);
}

/* ------------------------------------------------------------ área de transferência */

/* No navegador, para colar em outra página, fragmento ou aba. */
const CLIPBOARD = 'cms.editor.blocks';
const LAYOUT_CLIPBOARD = 'cms.editor.layout';

function readStored<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null;
  } catch {
    return null;
  }
}
function copy() {
  const nodes = chosen();
  localStorage.setItem(CLIPBOARD, JSON.stringify(nodes));
  state().announce(nodes.length > 1 ? `${nodes.length} blocos copiados.` : 'Copiado.');
}
const copied = ({ types }: CommandScope) =>
  (readStored<BlockNode[]>(CLIPBOARD) ?? []).filter((node) => types.has(node.type));

/* ------------------------------------------------------------------------- organizar */

const GROUP_TYPE = 'SECTION';
function group({ types }: CommandScope) {
  const container = createNode(types.get(GROUP_TYPE)!);
  state().group(idsOf(chosen()), {
    ...container,
    name: 'Grupo',
    // sem respiro nem fundo: o grupo só organiza
    props: { ...container.props, width: 'FULL', spacing: 'NONE', background: 'NONE' },
  });
}
/** Põe os escolhidos na mesma linha, ou um embaixo do outro. */
function arrange(side: 'right' | 'after') {
  const { change, breakpoint } = state();
  const [first, ...others] = idsOf(chosen());
  animate(() =>
    change((draft) => {
      let anchorId = first;
      for (const id of others) {
        const { parentId } = locate(draft.tree, anchorId)!;
        placeBlock(draft.tree, id, { parentId, anchorId, side }, breakpoint);
        anchorId = id;
      }
    }),
  );
}
const canArrange = ({ editable }: CommandScope) => {
  const nodes = chosen();
  return (
    editable &&
    nodes.length > 1 &&
    areSiblings(nodes) &&
    !nodes.some((node) => node.locked)
  );
};
/** Liga para todos, a não ser que já esteja ligado em todos. */
function toggleAll(key: 'hidden' | 'locked') {
  const nodes = chosen();
  const value = !nodes.every((node) => node[key]);
  state().change((draft) => {
    for (const { id } of nodes) find(draft.tree, id)![key] = value;
  });
}
function shift(by: -1 | 1) {
  const node = only();
  if (!node) return;
  animate(() => state().shift(node.id, by));
  reveal(node.id);
}
const canShift = (by: -1 | 1) => {
  const node = only();
  const at = node && locate(state().doc!.tree, node.id);
  return !!at && !node.locked && !!at.list[at.index + by];
};

/* ------------------------------------------------------------------------ selecionar */

const parentOf = () => {
  const { doc, selected } = state();
  return doc && selected ? pathTo(doc.tree, selected).at(-2) : undefined;
};
/** Edita o primeiro texto do bloco; num contêiner, desce para o primeiro filho. */
function goInside({ types, editable }: CommandScope) {
  const node = only();
  if (!node) return;
  const [text] = textsOf(types.get(node.type)?.propsSchema, node.props);
  if (node.children?.length) state().select(node.children[0].id);
  else if (text && editable) state().edit({ id: node.id, path: text.path });
}
function selectSiblings() {
  const { doc, selected, selectMany } = state();
  if (!doc) return;
  selectMany(idsOf((selected && locate(doc.tree, selected)?.list) || doc.tree));
}

/* ------------------------------------------------------------------------------- ver */

const LEVELS = [0.25, 0.5, 0.75, 1, 1.5, 2];
export const ZOOM_LIMITS = { minimum: 0.2, maximum: 2 };
function step(by: -1 | 1) {
  const { scale, setZoom } = state();
  const next =
    by > 0
      ? LEVELS.find((level) => level > scale + 0.01)
      : LEVELS.findLast((level) => level < scale - 0.01);
  if (next) setZoom(next);
}
function zoomToSelection() {
  const { selected, setZoom } = state();
  const block = selected && blockElement(selected);
  const stage = block && block.closest('main');
  if (!block || !stage) return;
  const room = Math.min(
    (stage.clientWidth - 96) / block.offsetWidth,
    (stage.clientHeight - 96) / block.offsetHeight,
  );
  setZoom(Math.min(ZOOM_LIMITS.maximum, Math.max(ZOOM_LIMITS.minimum, room)));
  // dois quadros: o primeiro aplica a escala nova
  requestAnimationFrame(() =>
    requestAnimationFrame(() =>
      block.scrollIntoView({ block: 'center', inline: 'center' }),
    ),
  );
}

const always = () => true;
const hasSelection = () => state().selection.length > 0;
const canEditSelection = ({ editable }: CommandScope) => editable && hasSelection();
const isFree = (node: BlockNode) => !node.locked;

export const COMMANDS: Command[] = [
  {
    id: 'undo',
    label: 'Desfazer',
    group: 'Editar',
    icon: Undo2,
    keys: 'Mod+Z',
    isAvailable: ({ editable }) => editable && state().past.length > 0,
    run: () => state().undo(),
  },
  {
    id: 'redo',
    label: 'Refazer',
    group: 'Editar',
    icon: Redo2,
    keys: 'Mod+Shift+Z',
    isAvailable: ({ editable }) => editable && state().future.length > 0,
    run: () => state().redo(),
  },
  {
    id: 'inside',
    label: 'Editar o texto, ou entrar no contêiner',
    group: 'Editar',
    icon: TextCursorInput,
    keys: 'Enter',
    isAvailable: () => !!only(),
    run: goInside,
  },
  {
    id: 'copy',
    label: 'Copiar',
    group: 'Editar',
    icon: Copy,
    keys: 'Mod+C',
    isAvailable: hasSelection,
    run: copy,
  },
  {
    id: 'cut',
    label: 'Recortar',
    group: 'Editar',
    icon: Scissors,
    keys: 'Mod+X',
    isAvailable: (scope) => canEditSelection(scope) && chosen().every(isFree),
    run: () => {
      copy();
      state().remove(state().selection);
    },
  },
  {
    id: 'paste',
    label: 'Colar',
    group: 'Editar',
    icon: ClipboardPaste,
    keys: 'Mod+V',
    isAvailable: (scope) => scope.editable && copied(scope).length > 0,
    run: (scope) => {
      state().paste(copied(scope), isContainerIn(scope));
      reveal(state().selected);
    },
  },
  {
    id: 'duplicate',
    label: 'Duplicar',
    group: 'Editar',
    icon: CopyPlus,
    keys: 'Mod+D',
    isAvailable: canEditSelection,
    run: () => {
      state().duplicate(state().selection);
      reveal(state().selected);
    },
  },
  {
    id: 'rename',
    label: 'Renomear',
    group: 'Editar',
    icon: Pencil,
    keys: 'F2',
    isAvailable: ({ editable }) => editable && !!only(),
    run: () => state().rename(only()!.id),
  },
  {
    id: 'copy-layout',
    label: 'Copiar tamanho e posição',
    group: 'Editar',
    icon: Copy,
    keys: 'Mod+Alt+C',
    isAvailable: () => !!only(),
    run: () => {
      localStorage.setItem(LAYOUT_CLIPBOARD, JSON.stringify(only()!.layout ?? {}));
      state().announce('Tamanho e posição copiados.');
    },
  },
  {
    id: 'paste-layout',
    label: 'Colar tamanho e posição',
    group: 'Editar',
    icon: ClipboardPaste,
    keys: 'Mod+Alt+V',
    isAvailable: (scope) => canEditSelection(scope) && !!readStored(LAYOUT_CLIPBOARD),
    run: () => {
      const wanted = readStored<Record<string, BlockLayout>>(LAYOUT_CLIPBOARD)!;
      const nodes = chosen();
      state().change((draft) => {
        for (const { id } of nodes) {
          const node = find(draft.tree, id)!;
          // a ordem e a visibilidade são de cada bloco
          node.layout = Object.fromEntries(
            [...new Set([...Object.keys(wanted), ...Object.keys(node.layout ?? {})])].map(
              (code) => [
                code,
                {
                  ...node.layout?.[code],
                  colSpan: wanted[code]?.colSpan ?? null,
                  colStart: wanted[code]?.colStart ?? null,
                  justifySelf: wanted[code]?.justifySelf ?? null,
                },
              ],
            ),
          );
        }
      });
    },
  },
  {
    id: 'remove',
    label: 'Remover',
    group: 'Editar',
    icon: Trash2,
    keys: 'Delete',
    danger: true,
    isAvailable: (scope) => canEditSelection(scope) && chosen().some(isFree),
    run: () => state().remove(state().selection),
  },
  {
    id: 'group',
    label: 'Agrupar',
    group: 'Organizar',
    icon: Group,
    keys: 'Mod+G',
    isAvailable: (scope) =>
      canEditSelection(scope) && scope.types.has(GROUP_TYPE) && areSiblings(chosen()),
    run: group,
  },
  {
    id: 'ungroup',
    label: 'Desagrupar',
    group: 'Organizar',
    icon: Ungroup,
    keys: 'Mod+Shift+G',
    isAvailable: ({ editable }) => {
      const node = only();
      return editable && !!node?.children?.length && !node.locked;
    },
    run: () => state().ungroup(only()!.id),
  },
  {
    id: 'side-by-side',
    label: 'Pôr lado a lado',
    group: 'Organizar',
    icon: Columns3,
    isAvailable: (scope) =>
      canArrange(scope) && chosen().length * 2 <= columnsOf(state().breakpoint),
    run: () => arrange('right'),
  },
  {
    id: 'stack',
    label: 'Empilhar',
    group: 'Organizar',
    icon: Rows3,
    isAvailable: canArrange,
    run: () => arrange('after'),
  },
  {
    id: 'up',
    label: 'Mover para cima',
    group: 'Organizar',
    icon: ArrowUp,
    keys: 'Mod+[',
    isAvailable: ({ editable }) => editable && canShift(-1),
    run: () => shift(-1),
  },
  {
    id: 'down',
    label: 'Mover para baixo',
    group: 'Organizar',
    icon: ArrowDown,
    keys: 'Mod+]',
    isAvailable: ({ editable }) => editable && canShift(1),
    run: () => shift(1),
  },
  {
    id: 'hide',
    label: 'Esconder do site',
    group: 'Organizar',
    icon: EyeOff,
    keys: 'Mod+Shift+H',
    isAvailable: (scope) =>
      canEditSelection(scope) && !chosen().every((node) => node.hidden),
    run: () => toggleAll('hidden'),
  },
  {
    id: 'show',
    label: 'Mostrar no site',
    group: 'Organizar',
    icon: Eye,
    keys: 'Mod+Shift+H',
    isAvailable: (scope) =>
      canEditSelection(scope) && chosen().every((node) => node.hidden),
    run: () => toggleAll('hidden'),
  },
  {
    id: 'lock',
    label: 'Travar',
    group: 'Organizar',
    icon: Lock,
    keys: 'Mod+Shift+L',
    isAvailable: (scope) =>
      canEditSelection(scope) && !chosen().every((node) => node.locked),
    run: () => toggleAll('locked'),
  },
  {
    id: 'unlock',
    label: 'Destravar',
    group: 'Organizar',
    icon: LockOpen,
    keys: 'Mod+Shift+L',
    isAvailable: (scope) =>
      canEditSelection(scope) && chosen().every((node) => node.locked),
    run: () => toggleAll('locked'),
  },
  {
    id: 'parent',
    label: 'Selecionar o contêiner',
    group: 'Selecionar',
    icon: CornerLeftUp,
    keys: 'Shift+Enter',
    isAvailable: () => !!parentOf(),
    run: () => {
      const parent = parentOf();
      if (parent) state().select(parent.id);
    },
  },
  {
    id: 'siblings',
    label: 'Selecionar todos do mesmo nível',
    group: 'Selecionar',
    icon: SquareDashedMousePointer,
    keys: 'Mod+A',
    isAvailable: () => !!state().doc?.tree.length,
    run: selectSiblings,
  },
  {
    id: 'zoom-in',
    label: 'Aproximar',
    group: 'Ver',
    icon: ZoomIn,
    keys: 'Mod++',
    isAvailable: always,
    run: () => step(1),
  },
  {
    id: 'zoom-out',
    label: 'Afastar',
    group: 'Ver',
    icon: ZoomOut,
    keys: 'Mod+-',
    isAvailable: always,
    run: () => step(-1),
  },
  {
    id: 'zoom-real',
    label: 'Tamanho real (100%)',
    group: 'Ver',
    icon: Scan,
    keys: 'Mod+0',
    isAvailable: always,
    run: () => state().setZoom(1),
  },
  {
    id: 'zoom-fit',
    label: 'Ajustar ao espaço',
    group: 'Ver',
    icon: Maximize,
    keys: 'Shift+1',
    isAvailable: always,
    run: () => state().setZoom('fit'),
  },
  {
    id: 'zoom-selection',
    label: 'Aproximar da seleção',
    group: 'Ver',
    icon: ZoomIn,
    keys: 'Shift+2',
    isAvailable: hasSelection,
    run: zoomToSelection,
  },
  {
    id: 'panels',
    label: 'Mostrar ou esconder os painéis',
    group: 'Ver',
    icon: PanelsLeftRight,
    keys: 'Mod+\\',
    isAvailable: always,
    run: ({ togglePanels }) => togglePanels(),
  },
  {
    id: 'save',
    label: 'Salvar agora',
    group: 'Ver',
    icon: Save,
    keys: 'Mod+S',
    isAvailable: ({ editable }) => editable,
    run: ({ saveNow }) => saveNow(),
  },
  {
    id: 'actions',
    label: 'Buscar blocos e ações',
    group: 'Ver',
    icon: Search,
    keys: 'Mod+K',
    isAvailable: always,
    run: ({ openActions }) => openActions(),
  },
  {
    id: 'shortcuts',
    label: 'Atalhos do teclado',
    group: 'Ver',
    icon: Keyboard,
    keys: '?',
    isAvailable: always,
    run: ({ openShortcuts }) => openShortcuts(),
  },
];

/* --------------------------------------------------------------------------- teclado */

const isMac = /Mac|iP(hone|ad)/.test(navigator.userAgent);
const KEY_NAMES: Record<string, string> = isMac
  ? { Mod: '⌘', Shift: '⇧', Alt: '⌥', Delete: '⌫' }
  : { Mod: 'Ctrl' };
/** "Mod+Shift+G" como a pessoa vê no teclado dela. */
export const spellKeys = (keys: string) =>
  keys
    .split(/\+(?!$)/)
    .map((key) => KEY_NAMES[key] ?? key)
    .join(isMac ? ' ' : '+');

export function matchesKeys(event: KeyboardEvent, keys: string) {
  const parts = keys.split(/\+(?!$)/);
  const wanted = parts.at(-1)!;
  const needs = (modifier: string) => parts.includes(modifier);
  if ((event.ctrlKey || event.metaKey) !== needs('Mod')) return false;
  if (event.altKey !== needs('Alt')) return false;
  // cada teclado põe estes sinais num lugar: o Shift não conta
  if (/^[^\w]$/.test(wanted))
    return event.key === wanted || (wanted === '+' && event.key === '=');
  if (event.shiftKey !== needs('Shift')) return false;
  if (/^\d$/.test(wanted)) return event.code === `Digit${wanted}` || event.key === wanted;
  if (wanted === 'Delete') return event.key === 'Delete' || event.key === 'Backspace';
  // com Alt, o Mac troca a letra por um sinal
  return (
    event.key.toLowerCase() === wanted.toLowerCase() ||
    (event.altKey && event.code === `Key${wanted}`)
  );
}

/** Atalhos que valem até com o cursor num campo de texto. */
export const WORKS_WHILE_TYPING = new Set(['actions', 'save']);
