import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import type { BlockNode, BlockType, PageDocument } from '@/lib/api';
import {
  childrenOf,
  cloneWithNewIds,
  find,
  isInside,
  locate,
  ROOT,
  tempId,
} from './tree';

export type Breakpoint = 'xs' | 'md' | 'lg';
/** Largura da moldura em cada tamanho de tela (px do site). */
export const FRAME_WIDTH: Record<Breakpoint, number> = { xs: 390, md: 820, lg: 1240 };
export type Zoom = 'fit' | number;
export type Kind = 'page' | 'fragment';

interface EditorState {
  doc: PageDocument | null;
  selected: string | null;
  breakpoint: Breakpoint;
  /**
   * Zoom pedido e escala aplicada ('fit' depende do espaço livre, medido em <Stage/>).
   */
  zoom: Zoom;
  scale: number;
  dirty: boolean;
  past: PageDocument[];
  future: PageDocument[];
  load: (doc: PageDocument) => void;
  select: (id: string | null) => void;
  setBreakpoint: (breakpoint: Breakpoint) => void;
  setZoom: (zoom: Zoom) => void;
  setScale: (scale: number) => void;
  /**
   * Toda alteração do documento passa aqui: guarda o histórico (desfazer) e marca para
   * salvar.
   */
  change: (mutate: (doc: PageDocument) => void) => void;
  insert: (type: BlockType, parentId: string, index: number) => string;
  move: (id: string, parentId: string, index: number) => void;
  remove: (id: string) => void;
  duplicate: (id: string) => void;
  /** Troca de lugar com o vizinho de cima (-1) ou de baixo (1), no mesmo contêiner. */
  shift: (id: string, by: -1 | 1) => void;
  undo: () => void;
  redo: () => void;
  markSaved: () => void;
}

const HISTORY = 60;

export const useEditor = create<EditorState>()(
  immer((set, get) => ({
    doc: null,
    selected: null,
    breakpoint: window.matchMedia('(max-width: 760px)').matches ? 'xs' : 'lg',
    zoom: 'fit',
    scale: 1,
    dirty: false,
    past: [],
    future: [],

    load: (doc) =>
      set((state) => {
        state.doc = doc;
        state.dirty = false;
        state.past = [];
        state.future = [];
      }),
    select: (id) =>
      set((state) => {
        state.selected = id;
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

    change: (mutate) =>
      set((state) => {
        if (!state.doc) return;
        state.past.push(structuredClone(get().doc!));
        if (state.past.length > HISTORY) state.past.shift();
        state.future = [];
        mutate(state.doc as PageDocument);
        state.dirty = true;
      }),

    insert: (type, parentId, index) => {
      const id = tempId();
      const defaults = Object.fromEntries(
        Object.entries(type.defaultProps ?? {}).filter(([key]) => !key.startsWith('__')),
      );
      get().change((draft) => {
        const list = childrenOf(draft.tree, parentId) ?? draft.tree;
        list.splice(Math.min(index, list.length), 0, {
          id,
          type: type.code,
          props: defaults,
          dataSourceId: (type.defaultProps?.__defaultDataSourceId as string) ?? null,
          ...(type.isContainer ? { children: [] } : {}),
        });
      });
      set((state) => {
        state.selected = id;
      });
      return id;
    },

    move: (id, parentId, index) => {
      const currentDocument = get().doc;
      if (
        !currentDocument ||
        (parentId !== ROOT && isInside(currentDocument.tree, id, parentId))
      )
        return; // não move para dentro de si mesmo
      get().change((draft) => {
        const from = locate(draft.tree, id);
        const to = childrenOf(draft.tree, parentId);
        if (!from || !to) return;
        const [node] = from.list.splice(from.index, 1);
        const adjusted = from.list === to && from.index < index ? index - 1 : index;
        to.splice(Math.min(adjusted, to.length), 0, node);
      });
    },

    remove: (id) => {
      get().change((draft) => {
        const at = locate(draft.tree, id);
        if (at && !at.list[at.index].locked) at.list.splice(at.index, 1);
      });
      set((state) => {
        if (state.selected === id) state.selected = null;
      });
    },

    duplicate: (id) =>
      get().change((draft) => {
        const at = locate(draft.tree, id);
        if (at) at.list.splice(at.index + 1, 0, cloneWithNewIds(at.list[at.index]));
      }),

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
      }),
    redo: () =>
      set((state) => {
        const next = state.future.pop();
        if (!next || !state.doc) return;
        state.past.push(structuredClone(get().doc!));
        state.doc = next;
        state.dirty = true;
      }),
    markSaved: () =>
      set((state) => {
        state.dirty = false;
      }),
  })),
);

export const selectedNode = (state: EditorState): BlockNode | undefined =>
  state.doc && state.selected ? find(state.doc.tree, state.selected) : undefined;
export { ROOT };
