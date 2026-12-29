import { DEFAULT_BREAKPOINTS } from '@cms/layout-engine';
import { Monitor, Smartphone, Tablet } from 'lucide-react';
import type { BlockLayout, BlockNode } from '@/lib/api';
import type { Breakpoint } from './store';

/*
 * Leitura e escrita do layout por tamanho de tela. O CSS vale "daqui para cima", e a
 * grade muda de
 * 4 para 8 e 12 colunas: metade no celular são 2 colunas; no desktop, 6. Estas funções
 * mantêm a proporção nas telas
 * maiores que ainda acompanham a menor, e deixam em paz as que a pessoa já ajustou.
 */
export const DEVICES = [
  { value: 'xs', label: 'Celular', icon: Smartphone },
  { value: 'md', label: 'Tablet', icon: Tablet },
  { value: 'lg', label: 'Desktop', icon: Monitor },
] as const satisfies readonly { value: Breakpoint; label: string; icon: unknown }[];
const CODES: Breakpoint[] = DEVICES.map((device) => device.value);

type Layouts = Record<string, BlockLayout>;
export interface Placement {
  span: number;
  start: number | null;
}
/** Lado em que fica o bloco com a largura do próprio conteúdo. */
export type Side = 'start' | 'center' | 'end';
export const columnsOf = (breakpoint: Breakpoint) =>
  DEFAULT_BREAKPOINTS.find((candidate) => candidate.code === breakpoint)?.gridColumns ??
  12;
const hasColumns = (layout?: BlockLayout) =>
  layout?.colSpan != null || layout?.colStart != null;

/** Colunas que o bloco ocupa de fato neste tamanho, próprias ou herdadas de um menor. */
export function placementAt(
  layouts: Layouts | undefined,
  breakpoint: Breakpoint,
): Placement {
  const columns = columnsOf(breakpoint);
  const from = CODES.slice(0, CODES.indexOf(breakpoint) + 1)
    .reverse()
    .find((code) => hasColumns(layouts?.[code]));
  if (!from) return { span: columns, start: null };
  const { colSpan, colStart } = layouts![from];
  const start = colStart ?? null;
  const available = columnsOf(from) - (start ?? 1) + 1;
  return { span: Math.min(columns, colSpan ?? columnsOf(from), available), start };
}

const scaled = (
  { span, start }: Placement,
  from: Breakpoint,
  to: Breakpoint,
): Placement => {
  const ratio = columnsOf(to) / columnsOf(from);
  const nextStart = start === null ? null : Math.round((start - 1) * ratio) + 1;
  return {
    span: Math.max(
      1,
      Math.min(columnsOf(to) - (nextStart ?? 1) + 1, Math.round(span * ratio)),
    ),
    start: nextStart,
  };
};
const same = (left: Placement, right: Placement) =>
  left.span === right.span && left.start === right.start;

/**
 * Define largura e posição neste tamanho; `null` volta a acompanhar o tamanho menor.
 * Altera
 * `layouts` (rascunho do Immer).
 */
export function setPlacement(
  layouts: Layouts,
  breakpoint: Breakpoint,
  wanted: Placement | null,
) {
  const at = CODES.indexOf(breakpoint);
  const before = placementAt(layouts, breakpoint);
  const larger = CODES.slice(at + 1);
  const ownFrom = larger.findIndex(
    (code) =>
      hasColumns(layouts[code]) &&
      !same(placementAt(layouts, code), scaled(before, breakpoint, code)),
  );
  const followers = ownFrom < 0 ? larger : larger.slice(0, ownFrom);
  const smaller = CODES[at - 1];
  const next =
    wanted ??
    (smaller
      ? scaled(placementAt(layouts, smaller), smaller, breakpoint)
      : { span: columnsOf(breakpoint), start: null });
  const write = (code: Breakpoint, { span, start }: Placement) => {
    const rest = CODES.slice(0, CODES.indexOf(code)).some((other) =>
      hasColumns(layouts[other]),
    );
    // já ocupa a linha toda: nada a guardar
    const isDefault = !rest && span === columnsOf(code) && start === null;
    layouts[code] = {
      ...layouts[code],
      colSpan: isDefault ? null : span,
      colStart: isDefault ? null : start,
    };
  };
  if (!wanted) setFit(layouts, breakpoint, smaller ? fitAt(layouts, smaller) : null);
  write(breakpoint, next);
  for (const code of followers) write(code, scaled(next, breakpoint, code));
}

/**
 * O bloco tem só a largura do conteúdo neste tamanho? Devolve de que lado ele fica no
 * espaço que ocupa, ou `null` quando preenche o espaço.
 */
export function fitAt(layouts: Layouts | undefined, breakpoint: Breakpoint) {
  const side = CODES.slice(0, CODES.indexOf(breakpoint) + 1).reduce<string | null>(
    (current, code) => layouts?.[code]?.justifySelf ?? current,
    null,
  );
  return side === 'stretch' ? null : (side as Side | null);
}

/** Muda este tamanho e os maiores que ainda o acompanham. */
export function setFit(layouts: Layouts, breakpoint: Breakpoint, side: Side | null) {
  const at = CODES.indexOf(breakpoint);
  const next = CODES.findIndex((code, i) => i > at && layouts[code]?.justifySelf);
  const wanted = CODES.map((code, i) =>
    i >= at && (next < 0 || i < next) ? side : fitAt(layouts, code),
  );
  CODES.forEach((code, i) => {
    const own = wanted[i] === (wanted[i - 1] ?? null) ? null : (wanted[i] ?? 'stretch');
    if (own || layouts[code]) layouts[code] = { ...layouts[code], justifySelf: own };
  });
}

/** Este tamanho está igual ao menor, na mesma proporção? */
export function followsSmaller(layouts: Layouts | undefined, breakpoint: Breakpoint) {
  const smaller = CODES[CODES.indexOf(breakpoint) - 1];
  return (
    !smaller ||
    (fitAt(layouts, breakpoint) === fitAt(layouts, smaller) &&
      same(
        placementAt(layouts, breakpoint),
        scaled(placementAt(layouts, smaller), smaller, breakpoint),
      ))
  );
}

export const isVisibleAt = (layouts: Layouts | undefined, breakpoint: Breakpoint) =>
  CODES.slice(0, CODES.indexOf(breakpoint) + 1).reduce(
    (visible, code) => layouts?.[code]?.visible ?? visible,
    true,
  );

/** Mostra ou esconde só neste tamanho: os outros ficam como estavam. */
export function setVisible(layouts: Layouts, breakpoint: Breakpoint, visible: boolean) {
  const wanted = CODES.map((code) =>
    code === breakpoint ? visible : isVisibleAt(layouts, code),
  );
  CODES.forEach((code, i) => {
    const previous = i === 0 ? true : wanted[i - 1];
    if (wanted[i] !== previous) layouts[code] = { ...layouts[code], visible: wanted[i] };
    else if (layouts[code]) layouts[code] = { ...layouts[code], visible: null };
  });
}

const orderAt = (node: BlockNode, breakpoint: Breakpoint) =>
  CODES.slice(0, CODES.indexOf(breakpoint) + 1).reduce(
    (order, code) => node.layout?.[code]?.order ?? order,
    0,
  );
/**
 * Irmãos na ordem em que aparecem neste tamanho (a posição na página desempata, como no
 * CSS).
 */
export const visualOrder = (list: BlockNode[], breakpoint: Breakpoint) =>
  list
    .map((node, index) => ({ node, index }))
    .sort(
      (left, right) =>
        orderAt(left.node, breakpoint) - orderAt(right.node, breakpoint) ||
        left.index - right.index,
    )
    .map(({ node }) => node);
export const hasOwnOrder = (list: BlockNode[], breakpoint: Breakpoint) =>
  list.some((node) => node.layout?.[breakpoint]?.order != null);

/** Troca o bloco com o vizinho só neste tamanho. */
export function moveVisually(
  list: BlockNode[],
  id: string,
  breakpoint: Breakpoint,
  by: -1 | 1,
) {
  const ordered = visualOrder(list, breakpoint);
  const from = ordered.findIndex((node) => node.id === id);
  if (from < 0 || !ordered[from + by]) return;
  [ordered[from], ordered[from + by]] = [ordered[from + by], ordered[from]];
  setVisualOrder(ordered, breakpoint);
}
/**
 * Grava esta ordem só neste tamanho. Os números terminam em 0, então blocos novos entram
 * no fim.
 */
export function setVisualOrder(ordered: BlockNode[], breakpoint: Breakpoint) {
  ordered.forEach((node, position) => {
    node.layout = {
      ...node.layout,
      [breakpoint]: {
        ...node.layout?.[breakpoint],
        order: position - ordered.length + 1,
      },
    };
  });
}
export function resetOrder(list: BlockNode[], breakpoint: Breakpoint) {
  for (const node of list)
    if (node.layout?.[breakpoint]?.order != null)
      node.layout[breakpoint] = { ...node.layout[breakpoint], order: null };
}
