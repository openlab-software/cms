import {
  AutoScroller,
  Cursor,
  Feedback,
  PointerActivationConstraints,
  PointerSensor,
  PreventSelection,
} from '@dnd-kit/dom';
import { DragDropProvider, useDragDropManager, useDragDropMonitor } from '@dnd-kit/react';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal, flushSync } from 'react-dom';
import type { BlockNode, BlockType } from '@/lib/api';
import { blockIcon } from './blockIcons';
import {
  guidesInCanvas,
  targetInCanvas,
  targetInOutline,
  type Box,
  type Guide,
  type Target,
} from './dropTarget';
import * as css from './editor.css';
import { changesNothing, type Drop } from './placement';
import { createNode, useEditor, type Breakpoint } from './store';
import { find, topMost } from './tree';
import { labelOf } from './labels';

/** O que está sendo arrastado: um bloco novo da lista ou um que já está na página. */
export type DragData = { kind: 'new'; type: string } | { kind: 'move'; id: string };

/*
 * O dnd-kit cuida do gesto (mouse, toque, Esc e rolagem nas bordas). O cartão que segue o
 * ponteiro e o lugar da soltura são daqui.
 */
const PLUGINS = [
  AutoScroller,
  Cursor,
  Feedback.configure({ feedback: 'none' }),
  PreventSelection,
];
export const SENSORS = [
  PointerSensor.configure({
    activationConstraints: (event) =>
      event.pointerType === 'touch'
        ? // segurar para arrastar: deslizar o dedo continua rolando a página
          [new PointerActivationConstraints.Delay({ value: 220, tolerance: 8 })]
        : [new PointerActivationConstraints.Distance({ value: 5 })],
    // um bloco travado não faz o contêiner dele andar no lugar
    preventActivation: (event, source) => {
      // a alça de largura tem o próprio gesto
      if ((event.target as Element).closest('[data-no-drag]')) return true;
      const block = (event.target as Element).closest('[data-b]');
      return !!block && !!source.element?.matches('[data-b]') && block !== source.element;
    },
  }),
];

/** Quanto um bloco novo precisa andar, em px, para poder ser solto. */
const MINIMUM_TRAVEL = 24;

type Preview =
  { state: 'outside' | 'same' } | { state: 'ready'; target: Target; clip: Box };

export function DragLayer({
  types,
  editable,
  onStart,
  children,
}: {
  types: Map<string, BlockType>;
  editable: boolean;
  onStart: (data: DragData) => void;
  children: ReactNode;
}) {
  return (
    <DragDropProvider plugins={PLUGINS} sensors={SENSORS}>
      {children}
      {editable && <Layer types={types} onStart={onStart} />}
    </DragDropProvider>
  );
}

function Layer({
  types,
  onStart,
}: {
  types: Map<string, BlockType>;
  onStart: (data: DragData) => void;
}) {
  const manager = useDragDropManager();
  const [data, setData] = useState<DragData | null>(null);
  const [preview, setPreview] = useState<Preview>({ state: 'outside' });
  const [guides, setGuides] = useState<Guide[]>([]);
  const card = useRef<HTMLDivElement>(null);
  const isTouch = useRef(false);
  /** Resposta de `changesNothing` para o último lugar: ela copia a árvore. */
  const lastCheck = useRef({ key: '', isSame: false });
  const staysPut = (
    tree: BlockNode[],
    id: string,
    drop: Drop,
    breakpoint: Breakpoint,
  ) => {
    const key = [id, drop.parentId, drop.anchorId, drop.side].join(' ');
    if (key !== lastCheck.current.key)
      lastCheck.current = { key, isSame: changesNothing(tree, id, drop, breakpoint) };
    return lastCheck.current.isSame;
  };

  const isContainer = (node: BlockNode) => !!types.get(node.type)?.isContainer;
  const readGuides = (dragged: DragData): Guide[] => {
    const { doc, breakpoint } = useEditor.getState();
    const origin = document.querySelector<HTMLElement>('[data-guides]');
    const frame = origin?.querySelector<HTMLElement>('[data-canvas]');
    if (!doc || !origin || !frame) return [];
    const movingId = dragged.kind === 'move' ? dragged.id : null;
    return guidesInCanvas(frame, origin, {
      tree: doc.tree,
      breakpoint,
      movingId,
      isContainer,
    });
  };
  const read = (dragged: DragData): Preview => {
    const { doc, breakpoint } = useEditor.getState();
    const point = manager?.dragOperation.position.current;
    if (!doc || !point) return { state: 'outside' };
    // na tela estreita a gaveta fecha ao pegar o bloco: soltar sem mover não insere nada
    const { initial } = manager.dragOperation.position;
    if (
      dragged.kind === 'new' &&
      Math.hypot(point.x - initial.x, point.y - initial.y) < MINIMUM_TRAVEL
    )
      return { state: 'outside' };
    const movingId = dragged.kind === 'move' ? dragged.id : null;
    const scene = { tree: doc.tree, breakpoint, movingId, isContainer };
    const under = document.elementFromPoint(point.x, point.y);
    const surface = under?.closest<HTMLElement>('[data-drop-surface]');
    if (!surface) return { state: 'outside' };
    const frame = surface.querySelector<HTMLElement>('[data-canvas]');
    const target = frame
      ? targetInCanvas(frame, point, scene)
      : targetInOutline(surface, point, scene);
    if (!target) return { state: 'same' };
    if (movingId && staysPut(doc.tree, movingId, target.drop, breakpoint))
      return { state: 'same' };
    const { left, top, width, height } = surface.getBoundingClientRect();
    return { state: 'ready', target, clip: { left, top, width, height } };
  };

  useDragDropMonitor({
    onDragStart: (event) => {
      const dragged = event.operation.source?.data as DragData | undefined;
      if (!dragged) return;
      const { nativeEvent } = event;
      isTouch.current =
        nativeEvent instanceof PointerEvent && nativeEvent.pointerType === 'touch';
      lastCheck.current = { key: '', isSame: false };
      setPreview({ state: 'outside' });
      setData(dragged);
      useEditor.getState().setDragging(true);
      onStart(dragged);
    },
    onDragEnd: (event) => {
      const dragged = event.operation.source?.data as DragData | undefined;
      const result = dragged && !event.canceled ? read(dragged) : null;
      setData(null);
      useEditor.getState().setDragging(false);
      if (dragged && result?.state === 'ready')
        commit(dragged, result.target.drop, types);
    },
  });

  // Lê a cada quadro: a página também anda sob o ponteiro parado, na rolagem das bordas.
  useEffect(() => {
    if (!data) return;
    let request = 0;
    let last = '';
    let lastSize = '';
    const tick = () => {
      // acompanham a rolagem sozinhas; só mudam se o canvas mudar de tamanho
      const origin = document.querySelector<HTMLElement>('[data-guides]');
      const size = `${origin?.offsetWidth} ${origin?.offsetHeight}`;
      if (size !== lastSize) {
        lastSize = size;
        setGuides(readGuides(data));
      }
      const point = manager?.dragOperation.position.current;
      if (point && card.current) {
        const { offsetWidth, offsetHeight } = card.current;
        const x = Math.min(point.x + 14, window.innerWidth - offsetWidth - 8);
        // no toque fica acima do dedo, que esconderia o cartão
        const y = isTouch.current
          ? Math.max(8, point.y - offsetHeight - 36)
          : Math.min(point.y + 18, window.innerHeight - offsetHeight - 8);
        card.current.style.transform = `translate(${x}px, ${y}px)`;
      }
      const next = read(data);
      const key = JSON.stringify(next);
      if (key !== last) {
        last = key;
        setPreview(next);
      }
      request = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(request);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, manager]);

  if (!data) return null;
  const doc = useEditor.getState().doc;
  const moving = data.kind === 'move' && doc ? find(doc.tree, data.id) : undefined;
  const blockType = types.get(data.kind === 'new' ? data.type : (moving?.type ?? ''));
  const Icon = blockIcon(blockType);
  const together = data.kind === 'move' ? movedWith(data.id).length : 1;
  return (
    <>
      <Guides guides={guides} />
      {preview.state === 'ready' && <Marks {...preview} types={types} />}
      <div ref={card} className={css.dragCard} data-state={preview.state} aria-hidden>
        <span className={css.dragName}>
          <Icon size={16} />
          {together > 1
            ? `${together} blocos`
            : moving
              ? labelOf(moving, types)
              : (blockType?.name ?? 'Bloco')}
        </span>
        <span className={css.dragPlace}>
          {preview.state === 'ready'
            ? describe(preview.target.drop, types)
            : preview.state === 'same'
              ? 'Fica onde está'
              : 'Solte em uma linha tracejada'}
        </span>
      </div>
    </>
  );
}

/** Os lugares possíveis, desde o começo do arraste. Ficam no canvas e rolam com ele. */
function Guides({ guides }: { guides: Guide[] }) {
  const origin = document.querySelector('[data-guides]');
  if (!origin) return null;
  return createPortal(
    <div className={css.guides} aria-hidden>
      {guides.map(({ shape, ...box }, i) => (
        <div key={i} className={css.guide} data-shape={shape} style={box} />
      ))}
    </div>,
    origin,
  );
}

/** Linha de inserção e contorno do contêiner, recortados na área visível do canvas. */
function Marks({
  target: { mark, container, drop, sides },
  clip,
  types,
}: {
  target: Target;
  clip: Box;
  types: Map<string, BlockType>;
}) {
  const within = ({ left, top, width, height }: Box): CSSProperties => ({
    left: left - clip.left,
    top: top - clip.top,
    width,
    height,
  });
  return (
    <div className={css.dropMarks} style={clip} aria-hidden>
      {container && (
        <div className={css.dropContainer} style={within(container)}>
          <span>{nameOf(drop.parentId, types)}</span>
        </div>
      )}
      {sides?.map((side, i) => (
        <div key={i} className={css.guide} data-shape="vertical" style={within(side)} />
      ))}
      <div className={css.dropMark} data-shape={mark.shape} style={within(mark)} />
    </div>
  );
}

const nameOf = (id: string | null, types: Map<string, BlockType>) => {
  const { doc } = useEditor.getState();
  const node = doc && id ? find(doc.tree, id) : undefined;
  return node ? labelOf(node, types) : null;
};

/** O destino em palavras: "Ao lado de Título, em Seção". */
export function describe(drop: Drop, types: Map<string, BlockType>) {
  const anchor = nameOf(drop.anchorId, types);
  const parent = nameOf(drop.parentId, types);
  if (!anchor) return parent ? `Dentro de ${parent}` : 'Na página';
  const place = {
    before: `Acima de ${anchor}`,
    after: `Abaixo de ${anchor}`,
    left: `À esquerda de ${anchor}`,
    right: `À direita de ${anchor}`,
    inside: '',
  }[drop.side];
  return parent ? `${place}, em ${parent}` : place;
}

/** Arrastar um dos blocos selecionados leva todos. */
const movedWith = (id: string) => {
  const { doc, selection } = useEditor.getState();
  if (!doc || !selection.includes(id)) return [id];
  return topMost(doc.tree, selection)
    .filter((node) => !node.locked)
    .map((node) => node.id);
};

function commit(dragged: DragData, drop: Drop, types: Map<string, BlockType>) {
  const { place, placeMany } = useEditor.getState();
  if (dragged.kind === 'move') {
    const ids = movedWith(dragged.id);
    animate(() => (ids.length > 1 ? placeMany(ids, drop) : place(dragged.id, drop)));
  } else {
    const blockType = types.get(dragged.type);
    if (blockType) animate(() => place(createNode(blockType), drop));
  }
}

const MOTION = { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' };

/**
 * Aplica a mudança e leva cada bloco da posição antiga até a nova, para dar para seguir
 * o que andou. O bloco que chegou aparece no lugar.
 */
export function animate(apply: () => void) {
  const blocks = () =>
    document.querySelectorAll<HTMLElement>('[data-canvas] [data-editor-block]');
  const before = new Map(
    [...blocks()].map((element) => [element.dataset.b!, element.getBoundingClientRect()]),
  );
  flushSync(apply);
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const { scale, selected } = useEditor.getState();
  const shifts = new Map<Element, { x: number; y: number }>();
  const measured = [...blocks()].map((element) => ({
    element,
    box: element.getBoundingClientRect(),
  }));
  for (const { element, box } of measured) {
    const old = before.get(element.dataset.b!);
    const shift = old ? { x: old.left - box.left, y: old.top - box.top } : { x: 0, y: 0 };
    shifts.set(element, shift);
    if (element.dataset.b === selected) {
      element.animate([{ opacity: 0.2 }, { opacity: 1 }], MOTION);
      continue;
    }
    // o contêiner já carrega os filhos: cada um anda só a diferença
    const parent = element.parentElement?.closest('[data-editor-block]');
    const carried = (parent && shifts.get(parent)) || { x: 0, y: 0 };
    const x = (shift.x - carried.x) / scale;
    const y = (shift.y - carried.y) / scale;
    if (Math.abs(x) + Math.abs(y) > 1)
      element.animate([{ translate: `${x}px ${y}px` }, { translate: '0 0' }], MOTION);
  }
}
