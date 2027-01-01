import type { BlockNode, BlockType } from '@/lib/api';

/** Nome dado pela pessoa ou, sem ele, o do tipo. */
export const labelOf = (node: BlockNode, types: Map<string, BlockType>) =>
  node.name?.trim() || (types.get(node.type)?.name ?? node.type);
