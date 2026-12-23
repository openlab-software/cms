import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import type { BlockNode, BlockType, PageDocument } from '../lib/api';
import { childrenOf, cloneWithNewIds, find, isInside, locate, ROOT, tempId } from './tree';

export type Breakpoint = 'xs' | 'md' | 'lg';
/** Largura da moldura em cada tamanho de tela (px do site). */
export const FRAME_WIDTH: Record<Breakpoint, number> = { xs: 390, md: 820, lg: 1240 };
export type Zoom = 'fit' | number;
export type Kind = 'page' | 'fragment';

interface EditorState {
  doc: PageDocument | null;
  selected: string | null;
  breakpoint: Breakpoint;
  /** Zoom pedido e escala aplicada ('fit' depende do espaço livre, medido em <Stage/>). */
  zoom: Zoom;
  scale: number;
  dirty: boolean;
  past: PageDocument[];
  future: PageDocument[];
  load: (doc: PageDocument) => void;
  select: (id: string | null) => void;
  setBreakpoint: (bp: Breakpoint) => void;
  setZoom: (z: Zoom) => void;
  setScale: (n: number) => void;
  /** Toda alteração do documento passa aqui: guarda o histórico (desfazer) e marca para salvar. */
  change: (fn: (doc: PageDocument) => void) => void;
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

export const useEditor = create<EditorState>()(immer((set, get) => ({
  doc: null, selected: null, breakpoint: window.matchMedia('(max-width: 760px)').matches ? 'xs' : 'lg', zoom: 'fit', scale: 1, dirty: false, past: [], future: [],

  load: (doc) => set((s) => { s.doc = doc; s.dirty = false; s.past = []; s.future = []; }),
  select: (id) => set((s) => { s.selected = id; }),
  setBreakpoint: (bp) => set((s) => { s.breakpoint = bp; }),
  setZoom: (z) => set((s) => { s.zoom = z; }),
  setScale: (n) => set((s) => { s.scale = n; }),

  change: (fn) => set((s) => {
    if (!s.doc) return;
    s.past.push(structuredClone(get().doc!));
    if (s.past.length > HISTORY) s.past.shift();
    s.future = [];
    fn(s.doc as PageDocument);
    s.dirty = true;
  }),

  insert: (type, parentId, index) => {
    const id = tempId();
    const defaults = Object.fromEntries(Object.entries(type.defaultProps ?? {}).filter(([k]) => !k.startsWith('__')));
    get().change((d) => {
      const list = childrenOf(d.tree, parentId) ?? d.tree;
      list.splice(Math.min(index, list.length), 0, {
        id, type: type.code, props: defaults, dataSourceId: (type.defaultProps?.__defaultDataSourceId as string) ?? null,
        ...(type.isContainer ? { children: [] } : {}),
      });
    });
    set((s) => { s.selected = id; });
    return id;
  },

  move: (id, parentId, index) => {
    const d0 = get().doc;
    if (!d0 || (parentId !== ROOT && isInside(d0.tree, id, parentId))) return; // não move para dentro de si mesmo
    get().change((d) => {
      const from = locate(d.tree, id);
      const to = childrenOf(d.tree, parentId);
      if (!from || !to) return;
      const [node] = from.list.splice(from.index, 1);
      const adjusted = from.list === to && from.index < index ? index - 1 : index;
      to.splice(Math.min(adjusted, to.length), 0, node);
    });
  },

  remove: (id) => {
    get().change((d) => { const at = locate(d.tree, id); if (at && !at.list[at.index].locked) at.list.splice(at.index, 1); });
    set((s) => { if (s.selected === id) s.selected = null; });
  },

  duplicate: (id) => get().change((d) => {
    const at = locate(d.tree, id);
    if (at) at.list.splice(at.index + 1, 0, cloneWithNewIds(at.list[at.index]));
  }),

  shift: (id, by) => {
    const at = get().doc && locate(get().doc!.tree, id);
    if (!at || at.list[at.index].locked || !at.list[at.index + by]) return;
    get().change((d) => {
      const { list, index } = locate(d.tree, id)!;
      const [node] = list.splice(index, 1);
      list.splice(index + by, 0, node);
    });
  },

  undo: () => set((s) => {
    const prev = s.past.pop();
    if (!prev || !s.doc) return;
    s.future.push(structuredClone(get().doc!));
    s.doc = prev;
    s.dirty = true;
  }),
  redo: () => set((s) => {
    const next = s.future.pop();
    if (!next || !s.doc) return;
    s.past.push(structuredClone(get().doc!));
    s.doc = next;
    s.dirty = true;
  }),
  markSaved: () => set((s) => { s.dirty = false; }),
})));

export const selectedNode = (s: EditorState): BlockNode | undefined => (s.doc && s.selected ? find(s.doc.tree, s.selected) : undefined);
export { ROOT };
