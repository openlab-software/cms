import type { BlockNode } from '../lib/api';

/** Operações puras sobre a árvore de blocos do documento (usadas pelo store com Immer). */
export const ROOT = 'root';

export function find(tree: BlockNode[], id: string): BlockNode | undefined {
  for (const n of tree) {
    if (n.id === id) return n;
    const c = n.children && find(n.children, id);
    if (c) return c;
  }
  return undefined;
}

/** Lista que contém o bloco, e a posição dele. */
export function locate(tree: BlockNode[], id: string, parentId = ROOT): { list: BlockNode[]; index: number; parentId: string } | undefined {
  const i = tree.findIndex((n) => n.id === id);
  if (i >= 0) return { list: tree, index: i, parentId };
  for (const n of tree) {
    const r = n.children && locate(n.children, id, n.id);
    if (r) return r;
  }
  return undefined;
}

export function childrenOf(tree: BlockNode[], parentId: string): BlockNode[] | undefined {
  if (parentId === ROOT) return tree;
  const p = find(tree, parentId);
  if (!p) return undefined;
  return (p.children ??= []);
}

export function isInside(tree: BlockNode[], ancestorId: string, id: string): boolean {
  const a = find(tree, ancestorId);
  return !!a && (a.id === id || !!(a.children && find(a.children, id)));
}

/** IDs gerados no cliente (UUID): o mesmo id segue no servidor, então seleção e traduções não se perdem ao salvar. */
export const tempId = () => crypto.randomUUID();

export function cloneWithNewIds(n: BlockNode): BlockNode {
  return { ...structuredClone(n), id: tempId(), locked: false, children: n.children?.map(cloneWithNewIds) };
}

export function walk(tree: BlockNode[], fn: (n: BlockNode, depth: number) => void, depth = 0) {
  for (const n of tree) { fn(n, depth); if (n.children) walk(n.children, fn, depth + 1); }
}
