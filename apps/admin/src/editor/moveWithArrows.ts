import type { KeyboardEvent } from 'react';
import type { BlockType } from '@/lib/api';
import { animate, describe } from './DragLayer';
import { nudge, type Direction } from './placement';
import { useEditor } from './store';

const DIRECTIONS: Record<string, Direction> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};

/** O mesmo que arrastar, pelo teclado, na alça do bloco. Anuncia o lugar novo. */
export function moveWithArrows(
  event: KeyboardEvent<HTMLElement>,
  id: string,
  types: Map<string, BlockType>,
) {
  const direction = DIRECTIONS[event.key];
  const { doc, breakpoint, place, announce } = useEditor.getState();
  if (!direction || !doc) return;
  event.preventDefault();
  const drop = nudge(
    doc.tree,
    id,
    direction,
    breakpoint,
    (node) => !!types.get(node.type)?.isContainer,
  );
  if (!drop) {
    announce('Não há mais para onde ir nessa direção.');
    return;
  }
  const message = describe(drop, types);
  animate(() => place(id, drop));
  announce(message);
  // ao mudar de contêiner a alça é recriada: o foco acompanha o bloco
  const block = document.querySelector<HTMLElement>(`[data-b="${CSS.escape(id)}"]`);
  block?.querySelector<HTMLElement>('[data-handle]')?.focus();
  block?.scrollIntoView({ block: 'nearest' });
}
