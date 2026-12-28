import type { BlockNode } from '@/lib/api';
import { canShareRow, rowsOf, type Drop } from './placement';
import type { Breakpoint } from './store';
import { find, locate, ROOT } from './tree';

/*
 * Do ponteiro para o lugar na árvore. Tudo é medido em px da tela, então as distâncias
 * são as mesmas em qualquer zoom do canvas.
 */
export interface Point {
  x: number;
  y: number;
}
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}
export interface Target {
  drop: Drop;
  /** Linha de inserção, ou a área inteira quando o contêiner está vazio. */
  mark: Box & { shape: 'horizontal' | 'vertical' | 'area' };
  /** Contorno do contêiner que recebe o bloco. */
  container: Box | null;
  /** Bordas do bloco sob o ponteiro que também aceitam soltar, ao lado dele. */
  sides?: Box[];
}
interface Scene {
  tree: BlockNode[];
  breakpoint: Breakpoint;
  movingId: string | null;
  isContainer: (node: BlockNode) => boolean;
}

/** Faixa na borda de um contêiner que ainda conta como "fora dele". */
const EDGE = 12;
/** Largura máxima da faixa lateral que põe o bloco ao lado. */
const BESIDE = 96;

const selector = (attribute: string, id: string) => `[${attribute}="${CSS.escape(id)}"]`;
const union = (boxes: DOMRect[]) => {
  const left = Math.min(...boxes.map((box) => box.left));
  const top = Math.min(...boxes.map((box) => box.top));
  return new DOMRect(
    left,
    top,
    Math.max(...boxes.map((box) => box.right)) - left,
    Math.max(...boxes.map((box) => box.bottom)) - top,
  );
};
/** O item mais perto num eixo; o meio do espaço entre dois é a divisa. */
const nearest = <Item extends { box: DOMRect }>(
  items: Item[],
  value: number,
  start: 'top' | 'left',
  end: 'bottom' | 'right',
) =>
  items.find((item, i) => {
    const next = items[i + 1];
    return !next || value < (item.box[end] + next.box[start]) / 2;
  })!;

/** Área útil do contêiner (sem o respiro interno), em px da tela. */
function contentBox(element: HTMLElement): DOMRect {
  const box = element.getBoundingClientRect();
  const scale = element.offsetWidth ? box.width / element.offsetWidth : 1;
  const style = getComputedStyle(element);
  const [top, right, bottom, left] = [
    style.paddingTop,
    style.paddingRight,
    style.paddingBottom,
    style.paddingLeft,
  ].map((padding) => parseFloat(padding) * scale);
  return new DOMRect(
    box.left + left,
    box.top + top,
    box.width - left - right,
    box.height - top - bottom,
  );
}

/** Lugar no canvas. Devolve `null` quando o ponteiro está sobre o próprio bloco. */
export function targetInCanvas(
  frame: HTMLElement,
  point: Point,
  scene: Scene,
): Target | null {
  const { breakpoint, movingId } = scene;
  const root = frame.querySelector<HTMLElement>('[data-cms-root]');
  if (!root) return null;
  let parentId = ROOT;
  let nodes = scene.tree;
  let grid = root;
  let outer: DOMRect | null = null;

  for (;;) {
    const area = contentBox(grid);
    const rows = measureRows(grid, nodes, breakpoint);
    if (rows.length === 0) {
      const empty = outer ?? frame.getBoundingClientRect();
      return {
        drop: { parentId, anchorId: null, side: 'inside' },
        mark: { ...boxOf(outer ? area : empty), shape: 'area' },
        container: outer && boxOf(outer),
      };
    }

    const row = nearest(rows, point.y, 'top', 'bottom');
    const cell = nearest(row.cells, point.x, 'left', 'right');
    const { node, box } = cell;
    const isInRow = point.y >= row.box.top && point.y <= row.box.bottom;
    if (node.id === movingId && isInRow) return null;

    const isContainer = scene.isContainer(node) && node.id !== movingId;
    const beside = isContainer ? EDGE * 1.5 : Math.min(box.width / 4, BESIDE);
    const toLeft = point.x - box.left;
    const toRight = box.right - point.x;
    const sideLine = (side: 'left' | 'right'): Box => {
      const at = row.cells.indexOf(cell);
      const neighbour = row.cells[side === 'left' ? at - 1 : at + 1];
      const opposite = side === 'left' ? neighbour?.box.right : neighbour?.box.left;
      return {
        left: opposite === undefined ? box[side] : (box[side] + opposite) / 2,
        top: row.box.top,
        width: 0,
        height: row.box.height,
      };
    };
    const sides =
      isInRow && canShareRow(row.nodes, movingId, breakpoint)
        ? [sideLine('left'), sideLine('right')]
        : [];
    if (sides.length > 0 && Math.min(toLeft, toRight) < beside) {
      const side = toLeft < toRight ? 'left' : 'right';
      return {
        drop: { parentId, anchorId: node.id, side },
        mark: { ...sideLine(side), shape: 'vertical' },
        container: outer && boxOf(outer),
        sides,
      };
    }

    const edge = Math.min(EDGE, box.height / 4);
    if (isContainer && point.y > box.top + edge && point.y < box.bottom - edge) {
      const inner = frame.querySelector<HTMLElement>(selector('data-slot-of', node.id));
      if (inner) {
        parentId = node.id;
        nodes = node.children ?? [];
        grid = inner;
        outer = box;
        continue;
      }
    }

    const side = point.y < row.box.top + row.box.height / 2 ? 'before' : 'after';
    const anchor = row.nodes.find((candidate) => candidate.id !== movingId);
    if (!anchor) return null; // a linha é só dele
    return {
      drop: { parentId, anchorId: anchor.id, side },
      mark: {
        left: area.left,
        top: lineAt(rows, rows.indexOf(row) + (side === 'before' ? 0 : 1)),
        width: area.width,
        height: 0,
        shape: 'horizontal',
      },
      container: outer && boxOf(outer),
      sides,
    };
  }
}

/** As linhas do contêiner com as medidas de cada bloco. */
function measureRows(grid: HTMLElement, nodes: BlockNode[], breakpoint: Breakpoint) {
  const items = new Map<string, DOMRect>();
  for (const node of nodes) {
    const element = grid.querySelector(selector('data-b', node.id));
    if (element) items.set(node.id, element.getBoundingClientRect());
  }
  return rowsOf(
    nodes.filter((node) => items.has(node.id)),
    breakpoint,
  ).map((nodesInRow) => {
    const cells = nodesInRow.map((node) => ({ node, box: items.get(node.id)! }));
    return { nodes: nodesInRow, cells, box: union(cells.map((cell) => cell.box)) };
  });
}

/** Altura da linha de inserção antes da linha `index`: o meio do espaço entre as duas. */
function lineAt(rows: { box: DOMRect }[], index: number) {
  const above = rows[index - 1]?.box.bottom;
  const below = rows[index]?.box.top;
  return above === undefined ? below : below === undefined ? above : (above + below) / 2;
}

export interface Guide extends Box {
  shape: 'horizontal' | 'area' | 'container';
}

/**
 * Todos os lugares do canvas que aceitam o bloco, para mostrar quando o arraste começa.
 * Ficam de fora o próprio bloco e as linhas que o deixariam onde está. As medidas são
 * relativas a `origin`.
 */
export function guidesInCanvas(
  frame: HTMLElement,
  origin: HTMLElement,
  { tree, breakpoint, movingId, isContainer }: Scene,
): Guide[] {
  const guides: Guide[] = [];
  const base = origin.getBoundingClientRect();
  const add = (shape: Guide['shape'], { left, top, width, height }: Box) =>
    guides.push({ shape, left: left - base.left, top: top - base.top, width, height });
  const visit = (grid: HTMLElement | null, nodes: BlockNode[], outer: DOMRect | null) => {
    if (!grid) return;
    const area = contentBox(grid);
    const rows = measureRows(grid, nodes, breakpoint);
    if (outer) add('container', outer);
    if (rows.length === 0) add('area', outer ? area : frame.getBoundingClientRect());
    const isAlone = (index: number) =>
      rows[index]?.nodes.length === 1 && rows[index].nodes[0].id === movingId;
    for (let i = 0; rows.length > 0 && i <= rows.length; i++)
      if (!isAlone(i) && !isAlone(i - 1))
        add('horizontal', {
          left: area.left,
          top: lineAt(rows, i),
          width: area.width,
          height: 0,
        });
    for (const { cells } of rows)
      for (const { node, box } of cells)
        if (isContainer(node) && node.id !== movingId)
          visit(
            frame.querySelector<HTMLElement>(selector('data-slot-of', node.id)),
            node.children ?? [],
            box,
          );
  };
  visit(frame.querySelector<HTMLElement>('[data-cms-root]'), tree, null);
  return guides;
}

/** Lugar na lista da aba Estrutura: a linha segue o recuo do nível onde o bloco cai. */
export function targetInOutline(
  outline: HTMLElement,
  point: Point,
  scene: Scene,
): Target | null {
  const { tree, breakpoint, movingId } = scene;
  const entries = [...outline.querySelectorAll<HTMLElement>('[data-outline-id]')].map(
    (element) => ({
      id: element.dataset.outlineId!,
      indent: parseFloat(getComputedStyle(element).paddingLeft),
      box: element.getBoundingClientRect(),
    }),
  );
  if (entries.length === 0)
    return {
      drop: { parentId: ROOT, anchorId: null, side: 'inside' },
      mark: { ...boxOf(outline.getBoundingClientRect()), shape: 'area' },
      container: null,
    };
  const entry = nearest(entries, point.y, 'top', 'bottom');
  if (entry.id === movingId) return null;
  const node = find(tree, entry.id);
  const at = locate(tree, entry.id);
  if (!node || !at) return null;
  const { box } = entry;
  const ratio = (point.y - box.top) / box.height;
  const isContainer = scene.isContainer(node);
  if (isContainer && ratio > 0.3 && (ratio < 0.7 || node.children?.length)) {
    const [first] = rowsOf(node.children ?? [], breakpoint);
    // na parte de baixo de um contêiner aberto, o lugar é antes do primeiro filho
    const opensFirst = ratio >= 0.7 && first && first[0].id !== movingId;
    return {
      drop: opensFirst
        ? { parentId: node.id, anchorId: first[0].id, side: 'before' }
        : { parentId: node.id, anchorId: null, side: 'inside' },
      mark: opensFirst
        ? lineBelow(box, entry.indent + 16)
        : { ...boxOf(box), shape: 'area' },
      container: null,
    };
  }

  const isUpper = ratio < 0.5;
  const row = rowsOf(at.list, breakpoint).find((candidate) => candidate.includes(node));
  // dentro de uma linha dividida, a vizinhança na lista é a vizinhança na tela
  const column = row?.indexOf(node) ?? 0;
  const isInside =
    !!row &&
    canShareRow(row, movingId, breakpoint) &&
    (row.some((member) => member.id === movingId) ||
      (isUpper ? column > 0 : column < row.length - 1));
  return {
    drop: {
      parentId: at.parentId,
      anchorId: node.id,
      side: isInside ? (isUpper ? 'left' : 'right') : isUpper ? 'before' : 'after',
    },
    mark: isUpper
      ? { ...lineBelow(box, entry.indent), top: box.top }
      : lineBelow(box, entry.indent),
    container: null,
  };
}

const boxOf = ({ left, top, width, height }: DOMRect): Box => ({
  left,
  top,
  width,
  height,
});
const lineBelow = (box: DOMRect, indent: number): Target['mark'] => ({
  left: box.left + indent,
  top: box.bottom,
  width: box.width - indent,
  height: 0,
  shape: 'horizontal',
});
