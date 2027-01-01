import { useState } from 'react';
import { createPortal } from 'react-dom';
import type { BlockNode } from '@/lib/api';
import * as css from './editor.css';
import { columnsOf, placementAt, setFit, setPlacement } from './responsive';
import { useEditor } from './store';
import { find } from './tree';

interface Grid {
  blockLeft: number;
  /** Largura de uma coluna e do espaço entre elas, em px da tela. */
  column: number;
  gap: number;
  box: { left: number; top: number; width: number; height: number };
}

/**
 * Alça na borda direita do bloco selecionado: puxar muda a largura de coluna em coluna,
 * no tamanho de tela aberto. Pelo teclado, a mesma mudança está em Propriedades.
 */
export function ResizeHandle({ node }: { node: BlockNode }) {
  const breakpoint = useEditor((state) => state.breakpoint);
  const change = useEditor((state) => state.change);
  const [grid, setGrid] = useState<Grid | null>(null);
  const columns = columnsOf(breakpoint);
  const { span, start } = placementAt(node.layout, breakpoint);
  const origin = document.querySelector<HTMLElement>('[data-guides]');

  const measure = (handle: HTMLElement): Grid | null => {
    const block = handle.closest<HTMLElement>('[data-editor-block]');
    const parent = block?.parentElement;
    if (!block || !parent || !origin) return null;
    const { scale } = useEditor.getState();
    const style = getComputedStyle(parent);
    const gap = (parseFloat(style.columnGap) || 0) * scale;
    const outer = parent.getBoundingClientRect();
    const corner = origin.getBoundingClientRect();
    const padding = parseFloat(style.paddingLeft) * scale;
    const width = outer.width - padding - parseFloat(style.paddingRight) * scale;
    const column = (width - gap * (columns - 1)) / columns;
    // o bloco ajustado ao conteúdo começa onde a área dele começa
    const blockLeft = start
      ? outer.left + padding + (start - 1) * (column + gap)
      : block.getBoundingClientRect().left;
    return {
      blockLeft,
      column,
      gap,
      box: {
        left: outer.left - corner.left + padding,
        top: outer.top - corner.top,
        width,
        height: outer.height,
      },
    };
  };
  return (
    <>
      <div
        className={css.resizeHandle}
        data-editor-chrome
        data-no-drag
        aria-hidden
        title="Puxe para mudar a largura"
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          setGrid(measure(event.currentTarget));
        }}
        onPointerMove={(event) => {
          if (!grid) return;
          const reach = event.clientX - grid.blockLeft + grid.gap;
          const wanted = Math.round(reach / (grid.column + grid.gap));
          const next = Math.max(1, Math.min(columns - (start ?? 1) + 1, wanted));
          if (next === span) return;
          change((draft) => {
            const layouts = (find(draft.tree, node.id)!.layout ??= {});
            setFit(layouts, breakpoint, null);
            setPlacement(layouts, breakpoint, { span: next, start });
          }, `resize:${node.id}`);
        }}
        onPointerUp={() => setGrid(null)}
        onPointerCancel={() => setGrid(null)}
        onClick={(event) => event.stopPropagation()}
      >
        {grid && (
          <span className={css.resizeValue}>
            {span} de {columns} colunas
          </span>
        )}
      </div>
      {grid &&
        origin &&
        createPortal(
          <div
            className={css.columnGuides}
            style={{
              ...grid.box,
              gap: grid.gap,
              gridTemplateColumns: `repeat(${columns}, 1fr)`,
            }}
            aria-hidden
          >
            {Array.from({ length: columns }, (_item, i) => (
              <span key={i} />
            ))}
          </div>,
          origin,
        )}
    </>
  );
}
