import type { BlockNode } from '@/lib/api';

/**
 * Operações puras sobre a árvore de blocos do documento (usadas pelo store com Immer).
 */
export const ROOT = 'root';

export function find(tree: BlockNode[], id: string): BlockNode | undefined {
  for (const node of tree) {
    if (node.id === id) return node;
    const found = node.children && find(node.children, id);
    if (found) return found;
  }
  return undefined;
}

/** Lista que contém o bloco, e a posição dele. */
export function locate(
  tree: BlockNode[],
  id: string,
  parentId = ROOT,
): { list: BlockNode[]; index: number; parentId: string } | undefined {
  const i = tree.findIndex((node) => node.id === id);
  if (i >= 0) return { list: tree, index: i, parentId };
  for (const node of tree) {
    const found = node.children && locate(node.children, id, node.id);
    if (found) return found;
  }
  return undefined;
}

export function childrenOf(tree: BlockNode[], parentId: string): BlockNode[] | undefined {
  if (parentId === ROOT) return tree;
  const parent = find(tree, parentId);
  if (!parent) return undefined;
  return (parent.children ??= []);
}

export function isInside(tree: BlockNode[], ancestorId: string, id: string): boolean {
  const ancestor = find(tree, ancestorId);
  return (
    !!ancestor &&
    (ancestor.id === id || !!(ancestor.children && find(ancestor.children, id)))
  );
}

/**
 * IDs gerados no cliente (UUID): o mesmo id segue no servidor, então seleção e traduções
 * não se perdem ao salvar.
 */
export const tempId = () => crypto.randomUUID();

export function cloneWithNewIds(node: BlockNode): BlockNode {
  return {
    ...structuredClone(node),
    id: tempId(),
    locked: false,
    children: node.children?.map(cloneWithNewIds),
  };
}

export function walk(
  tree: BlockNode[],
  visit: (node: BlockNode, depth: number) => void,
  depth = 0,
) {
  for (const node of tree) {
    visit(node, depth);
    if (node.children) walk(node.children, visit, depth + 1);
  }
}
