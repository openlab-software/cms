import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import * as css from './editor.css';
import { FRAME_WIDTH, useEditor } from './store';

const GUTTER = 48; // respiro à esquerda e à direita da moldura (24 + 24)

/**
 * Área do canvas. A moldura tem sempre a largura real do tamanho de tela escolhido e é reduzida com `transform`
 * para caber no espaço livre; assim o CSS de layout (@container) responde como no site. `--inv` desfaz a redução
 * em rótulos e linhas de inserção, que precisam continuar legíveis.
 */
export function Stage({ children }: { children: ReactNode }) {
  const bp = useEditor((st) => st.breakpoint);
  const zoom = useEditor((st) => st.zoom);
  const setScale = useEditor((st) => st.setScale);
  const scale = useEditor((st) => st.scale);
  const select = useEditor((st) => st.select);
  const area = useRef<HTMLElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  const [height, setHeight] = useState(0);
  const width = FRAME_WIDTH[bp];

  useEffect(() => {
    const ro = new ResizeObserver(() => {
      if (area.current) setRoom(area.current.clientWidth);
      if (page.current) setHeight(page.current.offsetHeight);
    });
    ro.observe(area.current!);
    ro.observe(page.current!);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (room) setScale(zoom === 'fit' ? Math.min(1, Math.max(0.2, (room - GUTTER) / width)) : zoom);
  }, [room, zoom, width, setScale]);

  return (
    <main ref={area} className={css.stage} aria-label="Canvas" onClick={(e) => { if (!(e.target as HTMLElement).closest('[data-cms-root]')) select(null); }}>
      <div className={css.scaled} style={{ width: width * scale, height: height * scale }}>
        <div ref={page} className={css.page} style={{ width, transform: `scale(${scale})`, '--inv': 1 / scale } as CSSProperties}>{children}</div>
      </div>
    </main>
  );
}
