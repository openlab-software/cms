import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import * as css from './editor.css';
import { FRAME_WIDTH, useEditor } from './store';

const GUTTER = 48; // respiro à esquerda e à direita da moldura (24 + 24)

/**
 * Área do canvas. A moldura tem sempre a largura real do tamanho de tela escolhido e é
 * reduzida com
 * `transform` para caber no espaço livre; assim o CSS de layout (@container) responde
 * como no site.
 * `--inv`
 * desfaz a redução em rótulos e linhas de inserção, que precisam continuar legíveis.
 */
export function Stage({
  children,
  toolbar,
}: {
  children: ReactNode;
  toolbar?: ReactNode;
}) {
  const breakpoint = useEditor((state) => state.breakpoint);
  const zoom = useEditor((state) => state.zoom);
  const setScale = useEditor((state) => state.setScale);
  const scale = useEditor((state) => state.scale);
  const select = useEditor((state) => state.select);
  const area = useRef<HTMLElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  const [height, setHeight] = useState(0);
  const width = FRAME_WIDTH[breakpoint];

  useEffect(() => {
    const resizeObserver = new ResizeObserver(() => {
      if (area.current) setRoom(area.current.clientWidth);
      if (page.current) setHeight(page.current.offsetHeight);
    });
    resizeObserver.observe(area.current!);
    resizeObserver.observe(page.current!);
    return () => resizeObserver.disconnect();
  }, []);
  useEffect(() => {
    if (room)
      setScale(
        zoom === 'fit' ? Math.min(1, Math.max(0.2, (room - GUTTER) / width)) : zoom,
      );
  }, [room, zoom, width, setScale]);

  return (
    <main
      ref={area}
      className={css.stage}
      aria-label="Canvas"
      data-drop-surface
      onClick={(event) => {
        if (!(event.target as HTMLElement).closest('[data-cms-root]')) select(null);
      }}
    >
      {toolbar && <div className={css.stageToolbar}>{toolbar}</div>}
      <div
        className={css.scaled}
        data-guides
        style={{ width: width * scale, height: height * scale }}
      >
        <div
          ref={page}
          className={css.page}
          style={
            { width, transform: `scale(${scale})`, '--inv': 1 / scale } as CSSProperties
          }
        >
          {children}
        </div>
      </div>
    </main>
  );
}
