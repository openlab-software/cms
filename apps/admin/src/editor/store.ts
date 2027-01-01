import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import type { BlockNode, BlockType, PageDocument } from '@/lib/api';
import { canShareRow, placeBlock, rowsOf, type Drop } from './placement';
import { childrenOf, cloneWithNewIds, find, locate, ROOT, tempId, topMost } from './tree';

export type Breakpoint = 'xs' | 'md' | 'lg';
/** Largura da moldura em cada tamanho de tela (px do site). */
export const FRAME_WIDTH: Record<Breakpoint, number> = { xs: 390, md: 820, lg: 1240 };
export type Zoom = 'fit' | number;
export type Kind = 'page' | 'fragment';

interface EditorState {
  doc: PageDocument | null;
  /** Bloco principal da seleção: o último escolhido. */
  selected: string | null;
  /** Todos os blocos escolhidos; `selected` é sempre um deles. */
  selection: string[];
  /** Texto em edição direto no canvas. */
  editing: TextTarget | null;
  /** Bloco com o nome em edição na Estrutura. */
  renaming: string | null;
  breakpoint: Breakpoint;
  /**
   * Zoom pedido e escala aplicada ('fit' depende do espaço livre, medido em <Stage/>).
   */
  zoom: Zoom;
  scale: number;
  dirty: boolean;
  /** Há um bloco sendo arrastado. */
  dragging: boolean;
  /** Última mensagem para leitores de tela. */
  announcement: string;
  past: PageDocument[];
  future: PageDocument[];
  load: (doc: PageDocument) => void;
  select: (id: string | null) => void;
  /** Soma o bloco à seleção, ou tira se já estava nela. */
  toggleSelected: (id: string) => void;
  selectMany: (ids: string[]) => void;
  edit: (target: TextTarget | null) => void;
  rename: (id: string | null) => void;
  setBreakpoint: (breakpoint: Breakpoint) => void;
  setZoom: (zoom: Zoom) => void;
  setScale: (scale: number) => void;
  setDragging: (dragging: boolean) => void;
  announce: (message: string) => void;
  /**
   * Toda alteração do documento passa aqui: guarda o histórico (desfazer) e marca para
   * salvar. Mudanças seguidas com a mesma `burst` (digitar num campo, puxar uma alça)
   * viram um passo só no histórico.
   */
  change: (mutate: (doc: PageDocument) => void, burst?: string) => void;
  insert: (type: BlockType, parentId: string, index: number) => void;
  /** Põe um bloco novo, ou o de id dado, no lugar indicado e o seleciona. */
  place: (moving: string | BlockNode, drop: Drop) => void;
  /** Leva vários blocos para o mesmo lugar, na ordem da página. */
  placeMany: (ids: string[], drop: Drop) => void;
  /**
   * Põe cópias dos blocos no contêiner selecionado, depois do bloco selecionado ou no
   * fim da página, e as seleciona.
   */
  paste: (nodes: BlockNode[], isContainer: (node: BlockNode) => boolean) => void;
  remove: (ids: string[]) => void;
  duplicate: (ids: string[]) => void;
  /** Envolve os blocos, que precisam ser irmãos, num contêiner novo. */
  group: (ids: string[], container: BlockNode) => void;
  /** Desfaz o contêiner: os filhos ficam no lugar dele. */
  ungroup: (id: string) => void;
  /** Troca de lugar com o vizinho de cima (-1) ou de baixo (1), no mesmo contêiner. */
  shift: (id: string, by: -1 | 1) => void;
  undo: () => void;
  redo: () => void;
  markSaved: () => void;
}

/** Campo de texto de um bloco: `path` é o caminho dentro de `props`. */
export interface TextTarget {
  id: string;
  path: (string | number)[];
}

const HISTORY = 100;
/** Pausa, em ms, que separa dois passos do histórico na mesma rajada. */
const BURST_PAUSE = 1200;
let lastBurst = { key: '', at: 0 };

/** Bloco novo com os valores iniciais do tipo. */
export const createNode = (type: BlockType): BlockNode => ({
  id: tempId(),
  type: type.code,
  props: Object.fromEntries(
    Object.entries(type.defaultProps ?? {}).filter(([key]) => !key.startsWith('__')),
  ),
  dataSourceId: (type.defaultProps?.__defaultDataSourceId as string) ?? null,
  ...(type.isContainer ? { children: [] } : {}),
});

export const useEditor = create<EditorState>()(
  immer((set, get) => ({
    doc: null,
    selected: null,
    selection: [],
    editing: null,
    renaming: null,
    breakpoint: window.matchMedia('(max-width: 760px)').matches ? 'xs' : 'lg',
    zoom: 'fit',
    scale: 1,
    dirty: false,
    dragging: false,
    announcement: '',
    past: [],
    future: [],

    load: (doc) =>
      set((state) => {
        state.doc = doc;
        state.dirty = false;
        state.past = [];
        state.future = [];
        state.editing = null;
        state.renaming = null;
      }),
    select: (id) =>
      set((state) => {
        pick(state, id ? [id] : []);
      }),
    toggleSelected: (id) =>
      set((state) => {
        pick(
          state,
          state.selection.includes(id)
            ? state.selection.filter((other) => other !== id)
            : [...state.selection, id],
        );
      }),
    selectMany: (ids) =>
      set((state) => {
        pick(state, ids);
      }),
    edit: (target) =>
      set((state) => {
        state.editing = target;
      }),
    rename: (id) =>
      set((state) => {
        state.renaming = id;
      }),
    setBreakpoint: (breakpoint) =>
      set((state) => {
        state.breakpoint = breakpoint;
      }),
    setZoom: (zoom) =>
      set((state) => {
        state.zoom = zoom;
      }),
    setScale: (scale) =>
      set((state) => {
        state.scale = scale;
      }),
    setDragging: (dragging) =>
      set((state) => {
        state.dragging = dragging;
      }),
    announce: (message) =>
      set((state) => {
        state.announcement = message;
      }),

    change: (mutate, burst) =>
      set((state) => {
        if (!state.doc) return;
        const now = Date.now();
        const continues =
          !!burst && lastBurst.key === burst && now - lastBurst.at < BURST_PAUSE;
        lastBurst = { key: burst ?? '', at: now };
        if (!continues || !state.past.length) {
          state.past.push(structuredClone(get().doc!));
          if (state.past.length > HISTORY) state.past.shift();
        }
        state.future = [];
        mutate(state.doc as PageDocument);
        state.dirty = true;
      }),

    insert: (type, parentId, index) => {
      const node = createNode(type);
      get().change((draft) => {
        const list = childrenOf(draft.tree, parentId) ?? draft.tree;
        list.splice(Math.min(index, list.length), 0, node);
      });
      set((state) => {
        pick(state, [node.id]);
      });
    },

    place: (moving, drop) => {
      const { breakpoint } = get();
      get().change((draft) => {
        placeBlock(draft.tree, moving, drop, breakpoint);
      });
      set((state) => {
        pick(state, [typeof moving === 'string' ? moving : moving.id]);
      });
    },

    placeMany: (ids, drop) => {
      const { breakpoint, doc } = get();
      if (!doc) return;
      const [first, ...others] = topMost(doc.tree, ids)
        .filter((node) => !node.locked)
        .map((node) => node.id);
      if (!first) return;
      get().change((draft) => {
        if (!placeBlock(draft.tree, first, drop, breakpoint)) return;
        let anchorId = first;
        for (const id of others) {
          const parentId = locate(draft.tree, anchorId)!.parentId;
          const list = childrenOf(draft.tree, parentId)!;
          const row = rowsOf(list, breakpoint).find((members) =>
            members.some((member) => member.id === anchorId),
          );
          // solto ao lado de outro bloco, o resto entra na mesma linha enquanto couber
          const isBeside = drop.side === 'left' || drop.side === 'right';
          const side =
            isBeside && row && canShareRow(row, id, breakpoint) ? 'right' : 'after';
          const next: Drop = { parentId, anchorId, side };
          if (placeBlock(draft.tree, id, next, breakpoint)) anchorId = id;
        }
      });
      set((state) => {
        pick(state, [first, ...others]);
      });
    },

    paste: (nodes, isContainer) => {
      const { doc, selected } = get();
      if (!doc || !nodes.length) return;
      const copies = nodes.map(cloneWithNewIds);
      const target = selected ? find(doc.tree, selected) : undefined;
      get().change((draft) => {
        const at = target && locate(draft.tree, target.id);
        if (at && isContainer(target)) childrenOf(draft.tree, target.id)!.push(...copies);
        else if (at) at.list.splice(at.index + 1, 0, ...copies);
        else draft.tree.push(...copies);
      });
      set((state) => {
        pick(
          state,
          copies.map((copy) => copy.id),
        );
      });
    },

    remove: (ids) => {
      const { doc } = get();
      const removable = doc
        ? topMost(doc.tree, ids).filter((node) => !node.locked && !holdsLocked(node))
        : [];
      if (!removable.length) return;
      get().change((draft) => {
        for (const { id } of removable) {
          const at = locate(draft.tree, id)!;
          at.list.splice(at.index, 1);
        }
      });
      set((state) => {
        pick(
          state,
          state.selection.filter((id) => find(state.doc!.tree, id)),
        );
      });
    },

    duplicate: (ids) => {
      const { doc } = get();
      if (!doc) return;
      const copies = new Map(
        topMost(doc.tree, ids).map((node) => [node.id, cloneWithNewIds(node)]),
      );
      if (!copies.size) return;
      // cópias de irmãos ficam juntas, depois do último deles
      const lastOfList = new Map<string, string>();
      for (const id of copies.keys()) lastOfList.set(locate(doc.tree, id)!.parentId, id);
      get().change((draft) => {
        for (const [parentId, lastId] of lastOfList) {
          const { list, index } = locate(draft.tree, lastId)!;
          const siblings = [...copies].filter(
            ([id]) => locate(doc.tree, id)!.parentId === parentId,
          );
          list.splice(index + 1, 0, ...siblings.map(([, copy]) => copy));
        }
      });
      set((state) => {
        pick(
          state,
          [...copies.values()].map((copy) => copy.id),
        );
      });
    },

    group: (ids, container) => {
      const { doc } = get();
      const members = doc ? topMost(doc.tree, ids) : [];
      if (!members.length) return;
      get().change((draft) => {
        const { list, index } = locate(draft.tree, members[0].id)!;
        const isMember = (node: BlockNode) =>
          members.some((member) => member.id === node.id);
        const inside = list.filter(isMember);
        const rest = list.filter((node) => !isMember(node));
        // um bloco sozinho passa a sua largura para o grupo e ocupa o grupo todo
        const layout = inside.length === 1 ? inside[0].layout : undefined;
        if (layout) inside[0].layout = undefined;
        rest.splice(index, 0, {
          ...container,
          ...(layout ? { layout } : {}),
          children: inside,
        });
        list.splice(0, list.length, ...rest);
      });
      set((state) => {
        pick(state, [container.id]);
      });
    },

    ungroup: (id) => {
      const { doc } = get();
      const inner = doc && find(doc.tree, id);
      if (!inner?.children?.length || inner.locked) return;
      const released = inner.children.map((child) => child.id);
      get().change((draft) => {
        const { list, index } = locate(draft.tree, id)!;
        list.splice(index, 1, ...(list[index].children ?? []));
      });
      set((state) => {
        pick(state, released);
      });
    },

    shift: (id, by) => {
      const at = get().doc && locate(get().doc!.tree, id);
      if (!at || at.list[at.index].locked || !at.list[at.index + by]) return;
      get().change((draft) => {
        const { list, index } = locate(draft.tree, id)!;
        const [node] = list.splice(index, 1);
        list.splice(index + by, 0, node);
      });
    },

    undo: () =>
      set((state) => {
        const previous = state.past.pop();
        if (!previous || !state.doc) return;
        state.future.push(structuredClone(get().doc!));
        state.doc = previous;
        state.dirty = true;
        settleSelection(state);
      }),
    redo: () =>
      set((state) => {
        const next = state.future.pop();
        if (!next || !state.doc) return;
        state.past.push(structuredClone(get().doc!));
        state.doc = next;
        state.dirty = true;
        settleSelection(state);
      }),
    markSaved: () =>
      set((state) => {
        state.dirty = false;
      }),
  })),
);

/** Troca a seleção; sair do bloco também encerra a edição do texto dele. */
function pick(
  state: Pick<EditorState, 'selected' | 'selection' | 'editing'>,
  ids: string[],
) {
  state.selection = ids;
  state.selected = ids.at(-1) ?? null;
  if (state.editing && !ids.includes(state.editing.id)) state.editing = null;
}

/** Depois de desfazer ou refazer, tira da seleção o que não existe mais. */
function settleSelection(state: EditorState) {
  lastBurst = { key: '', at: 0 };
  state.editing = null;
  pick(
    state,
    state.selection.filter((id) => find(state.doc!.tree, id)),
  );
}

/** Um contêiner com um bloco travado dentro também não pode sair. */
const holdsLocked = (node: BlockNode): boolean =>
  !!node.children?.some((child) => child.locked || holdsLocked(child));

export const selectedNode = (state: EditorState): BlockNode | undefined =>
  state.doc && state.selected ? find(state.doc.tree, state.selected) : undefined;
export { ROOT };
