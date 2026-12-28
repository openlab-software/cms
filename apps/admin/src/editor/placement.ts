import type { BlockNode } from '@/lib/api';
import {
  columnsOf,
  isVisibleAt,
  placementAt,
  setPlacement,
  setVisualOrder,
  visualOrder,
} from './responsive';
import type { Breakpoint } from './store';
import { childrenOf, find, isInside, locate, ROOT } from './tree';

/**
 * Lugar onde um bloco vai cair, sempre em relação a outro bloco:
 * - `before`/`after`: numa linha só dele, acima ou abaixo da linha de `anchorId`;
 * - `left`/`right`: na mesma linha, ao lado de `anchorId`;
 * - `inside`: no fim do contêiner (é o único possível quando ele está vazio).
 */
export type Side = 'before' | 'after' | 'left' | 'right' | 'inside';
export interface Drop {
  parentId: string;
  anchorId: string | null;
  side: Side;
}

/** Menor largura, em colunas, que um bloco pode ter ao dividir a linha com outros. */
const NARROWEST = 2;

const isShown = (node: BlockNode, breakpoint: Breakpoint) =>
  !node.hidden && isVisibleAt(node.layout, breakpoint);

/**
 * Agrupa os irmãos nas linhas em que aparecem neste tamanho de tela. Segue o
 * posicionamento automático do CSS Grid: um bloco desce de linha quando não cabe no resto
 * da atual ou quando a coluna inicial dele já passou.
 */
export function rowsOf(list: BlockNode[], breakpoint: Breakpoint): BlockNode[][] {
  const columns = columnsOf(breakpoint);
  const rows: BlockNode[][] = [];
  let next = 1; // primeira coluna livre da linha atual
  for (const node of visualOrder(list, breakpoint)) {
    if (!isShown(node, breakpoint)) continue;
    const { span, start } = placementAt(node.layout, breakpoint);
    const from = start ?? next;
    const fits = from >= next && from + span - 1 <= columns;
    if (rows.length && fits) rows[rows.length - 1].push(node);
    else rows.push([node]);
    next = (fits ? from : (start ?? 1)) + span;
  }
  return rows;
}

const has = (row: BlockNode[], id: string | null) => row.some((node) => node.id === id);

/** Cabe mais um bloco ao lado dos que já estão na linha? Trocar de lugar sempre cabe. */
export const canShareRow = (
  row: BlockNode[],
  movingId: string | null,
  breakpoint: Breakpoint,
) => has(row, movingId) || (row.length + 1) * NARROWEST <= columnsOf(breakpoint);

const place = (
  node: BlockNode,
  breakpoint: Breakpoint,
  span: number,
  start: number | null,
) => {
  const layouts = { ...node.layout };
  setPlacement(layouts, breakpoint, { span, start });
  node.layout = layouts;
};

/** Divide a linha em partes iguais. */
function share(row: BlockNode[], breakpoint: Breakpoint) {
  const columns = columnsOf(breakpoint);
  const each = Math.floor(columns / row.length);
  row.forEach((node, i) => {
    const extra = i < columns - each * row.length ? 1 : 0;
    place(node, breakpoint, each + extra, null);
  });
}

const spanOf = (row: BlockNode[], breakpoint: Breakpoint) =>
  row.reduce((sum, node) => sum + placementAt(node.layout, breakpoint).span, 0);

/**
 * Garante que a página mostre exatamente estas linhas: um bloco que subiria para o espaço
 * livre da linha de cima passa a começar na primeira coluna, o que o mantém embaixo.
 */
function settle(list: BlockNode[], rows: BlockNode[][], breakpoint: Breakpoint) {
  const wanted = rows.flat().map((node) => node.id);
  const current = visualOrder(list, breakpoint);
  const shown = current.filter((node) => wanted.includes(node.id));
  if (shown.some((node, i) => node.id !== wanted[i])) {
    const queue = rows.flat();
    setVisualOrder(
      current.map((node) => (wanted.includes(node.id) ? queue.shift()! : node)),
      breakpoint,
    );
  }
  for (const [first] of rows.slice(1)) {
    const row = rowsOf(list, breakpoint).find((candidate) => has(candidate, first.id));
    if (row && row[0].id !== first.id)
      place(first, breakpoint, placementAt(first.layout, breakpoint).span, 1);
  }
}

/** Linhas sem o bloco. Se a linha estava cheia, os que ficam ocupam o espaço dele. */
function withoutBlock(rows: BlockNode[][], id: string, breakpoint: Breakpoint) {
  return rows
    .map((row) => {
      if (!has(row, id)) return row;
      const rest = row.filter((node) => node.id !== id);
      if (rest.length && spanOf(row, breakpoint) === columnsOf(breakpoint))
        share(rest, breakpoint);
      return rest;
    })
    .filter((row) => row.length > 0);
}

/**
 * Põe um bloco no lugar indicado. `moving` é o id de um bloco da árvore ou um bloco novo.
 * Altera `tree` (rascunho do Immer ou cópia) e devolve se deu para colocar.
 */
export function placeBlock(
  tree: BlockNode[],
  moving: string | BlockNode,
  drop: Drop,
  breakpoint: Breakpoint,
): boolean {
  const movingId = typeof moving === 'string' ? moving : moving.id;
  const from = locate(tree, movingId);
  if (typeof moving === 'string' && (!from || from.list[from.index].locked)) return false;
  if (drop.anchorId === movingId) return false;
  if (drop.parentId !== ROOT && isInside(tree, movingId, drop.parentId)) return false;
  const list = childrenOf(tree, drop.parentId);
  if (!list) return false;

  const sameList = from?.list === list;
  const sourceRows = from ? rowsOf(from.list, breakpoint) : [];
  const sourceRow = sourceRows.find((row) => has(row, movingId));
  const isBeside = drop.side === 'left' || drop.side === 'right';
  const isSwap = isBeside && sameList && !!sourceRow && has(sourceRow, drop.anchorId);

  const node = from ? from.list[from.index] : (moving as BlockNode);
  let rows = sameList ? sourceRows : rowsOf(list, breakpoint);
  if (isSwap)
    rows = rows
      .map((row) => row.filter((candidate) => candidate.id !== movingId))
      .filter((row) => row.length > 0);
  else if (from) {
    const rest = withoutBlock(sourceRows, movingId, breakpoint);
    if (sameList) rows = rest;
    else {
      from.list.splice(from.index, 1);
      settle(from.list, rest, breakpoint);
    }
  }
  if (sameList) list.splice(from.index, 1);
  // a ordem por tamanho de tela só vale entre os irmãos antigos
  else
    for (const layout of Object.values(node.layout ?? {}))
      if (layout.order != null) layout.order = null;

  const rowIndex = rows.findIndex((row) => has(row, drop.anchorId));
  if (isBeside && rowIndex >= 0) {
    const row = rows[rowIndex];
    const at = row.findIndex((candidate) => candidate.id === drop.anchorId);
    const joined = row.toSpliced(drop.side === 'left' ? at : at + 1, 0, node);
    if (!isSwap) share(joined, breakpoint);
    else if (joined.some((member) => placementAt(member.layout, breakpoint).start))
      for (const member of joined)
        place(member, breakpoint, placementAt(member.layout, breakpoint).span, null);
    rows = rows.with(rowIndex, joined);
  } else {
    // quem dividia a linha volta à largura toda; quem já estava sozinho mantém a sua
    if (sourceRow && sourceRow.length > 1)
      place(node, breakpoint, columnsOf(breakpoint), null);
    const at =
      rowIndex < 0 ? rows.length : drop.side === 'before' ? rowIndex : rowIndex + 1;
    rows = rows.toSpliced(at, 0, [node]);
  }

  // na árvore, fica encostado no vizinho que aparece ao lado dele
  const shown = rows.flat();
  const position = shown.findIndex((candidate) => candidate.id === movingId);
  const isLeading = drop.side === 'before' || drop.side === 'left';
  const previous = list.findIndex((item) => item.id === shown[position - 1]?.id);
  const following = list.findIndex((item) => item.id === shown[position + 1]?.id);
  const index =
    isLeading && following >= 0 ? following : previous >= 0 ? previous + 1 : following;
  list.splice(index < 0 ? list.length : index, 0, node);
  settle(list, rows, breakpoint);
  return true;
}

export type Direction = 'up' | 'down' | 'left' | 'right';

/**
 * Próximo lugar pelo teclado. Para cima e para baixo percorre as linhas, entrando nos
 * contêineres e saindo deles; para os lados troca com o vizinho da linha.
 */
export function nudge(
  tree: BlockNode[],
  id: string,
  direction: Direction,
  breakpoint: Breakpoint,
  isContainer: (node: BlockNode) => boolean,
): Drop | null {
  const at = locate(tree, id);
  if (!at) return null;
  const { parentId } = at;
  const rows = rowsOf(at.list, breakpoint);
  const rowIndex = rows.findIndex((row) => has(row, id));
  if (rowIndex < 0) return null;
  const row = rows[rowIndex];
  const column = row.findIndex((node) => node.id === id);
  if (direction === 'left' || direction === 'right') {
    const neighbour = row[column + (direction === 'left' ? -1 : 1)];
    return neighbour ? { parentId, anchorId: neighbour.id, side: direction } : null;
  }
  const side = direction === 'up' ? 'before' : 'after';
  // sair do lado dos outros já é um passo
  if (row.length > 1) return { parentId, anchorId: row[column === 0 ? 1 : 0].id, side };
  const neighbours = rows[rowIndex + (direction === 'up' ? -1 : 1)];
  if (!neighbours) return parentId === ROOT ? null : leave(tree, parentId, side);
  if (neighbours.length > 1 || !isContainer(neighbours[0]))
    return { parentId, anchorId: neighbours[0].id, side };
  const [container] = neighbours;
  const inner = rowsOf(container.children ?? [], breakpoint);
  if (inner.length === 0 || direction === 'up')
    return { parentId: container.id, anchorId: null, side: 'inside' };
  return { parentId: container.id, anchorId: inner[0][0].id, side: 'before' };
}

const leave = (tree: BlockNode[], containerId: string, side: Side): Drop | null => {
  const at = locate(tree, containerId);
  return at ? { parentId: at.parentId, anchorId: containerId, side } : null;
};

/** O bloco ficaria exatamente como está? */
export function changesNothing(
  tree: BlockNode[],
  movingId: string,
  drop: Drop,
  breakpoint: Breakpoint,
): boolean {
  if (!find(tree, movingId)) return false;
  const copy = structuredClone(tree);
  if (!placeBlock(copy, movingId, drop, breakpoint)) return true;
  return look(copy, breakpoint) === look(tree, breakpoint);
}

/** O que se vê neste tamanho: linhas, larguras e posições, de cima a baixo. */
const look = (list: BlockNode[], breakpoint: Breakpoint): string =>
  JSON.stringify(
    rowsOf(list, breakpoint).map((row) =>
      row.map((node) => [
        node.id,
        placementAt(node.layout, breakpoint).span,
        placementAt(node.layout, breakpoint).start ?? 0,
        look(node.children ?? [], breakpoint),
      ]),
    ),
  );
