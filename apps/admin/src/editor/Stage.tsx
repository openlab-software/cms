import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { ZOOM_LIMITS } from './commands';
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

  // O ponto sob o ponteiro (ou o centro, pelo teclado) fica parado quando o zoom muda.
  const anchor = useRef<{ x: number; y: number } | null>(null);
  const before = useRef({ scale, left: 0, top: 0 });
  useLayoutEffect(() => {
    const view = area.current!;
    const outer = view.getBoundingClientRect();
    const box = view.querySelector('[data-guides]')!.getBoundingClientRect();
    const old = before.current;
    if (old.scale !== scale && zoom !== 'fit') {
      const x = anchor.current?.x ?? outer.left + outer.width / 2;
      const y = anchor.current?.y ?? outer.top + outer.height / 2;
      const ratio = scale / old.scale;
      view.scrollBy(
        box.left + (x - old.left) * ratio - x,
        box.top + (y - old.top) * ratio - y,
      );
    }
    anchor.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scale]);

  useEffect(() => {
    const view = area.current!;
    const keep = () => {
      const box = view.querySelector('[data-guides]')!.getBoundingClientRect();
      before.current = {
        scale: useEditor.getState().scale,
        left: box.left,
        top: box.top,
      };
    };
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      // sem isto o navegador aproxima a tela inteira
      event.preventDefault();
      const factor = Math.min(1.25, Math.max(0.8, Math.exp(-event.deltaY * 0.01)));
      const { scale: current, setZoom } = useEditor.getState();
      anchor.current = { x: event.clientX, y: event.clientY };
      setZoom(
        Math.min(ZOOM_LIMITS.maximum, Math.max(ZOOM_LIMITS.minimum, current * factor)),
      );
    };
    // toda mudança de zoom passa pelo store: guarda onde a moldura estava antes dela
    const stopKeeping = useEditor.subscribe((state, previous) => {
      if (state.zoom !== previous.zoom) keep();
    });
    const stopPanning = enablePanning(view);
    view.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      stopKeeping();
      stopPanning();
      view.removeEventListener('wheel', onWheel);
    };
  }, []);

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

/** Andar pelo canvas: espaço e arrastar, ou o botão do meio. */
function enablePanning(view: HTMLElement) {
  let isReady = false;
  let from: { x: number; y: number } | null = null;
  const show = () => {
    view.dataset.pan = from ? 'moving' : isReady ? 'ready' : '';
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.code !== 'Space') return;
    const target = event.target as HTMLElement;
    const isCanvas = target === document.body || view.contains(target);
    if (event.type === 'keydown') {
      if (!isCanvas || target.closest('input, textarea, button')) return;
      event.preventDefault();
      isReady = true;
    } else isReady = false;
    show();
  };
  const onDown = (event: PointerEvent) => {
    if (!(isReady && event.button === 0) && event.button !== 1) return;
    // antes dos blocos: aqui o gesto não seleciona nem arrasta
    event.preventDefault();
    event.stopPropagation();
    from = { x: event.clientX, y: event.clientY };
    view.setPointerCapture(event.pointerId);
    show();
  };
  const onMove = (event: PointerEvent) => {
    if (!from) return;
    view.scrollBy(from.x - event.clientX, from.y - event.clientY);
    from = { x: event.clientX, y: event.clientY };
  };
  const onUp = () => {
    if (!from) return;
    from = null;
    show();
    // o clique que vem depois do gesto não muda a seleção
    const swallow = (event: MouseEvent) => event.stopPropagation();
    view.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => view.removeEventListener('click', swallow, { capture: true }));
  };
  const onBlur = () => {
    isReady = false;
    show();
  };
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);
  window.addEventListener('blur', onBlur);
  view.addEventListener('pointerdown', onDown, { capture: true });
  view.addEventListener('pointermove', onMove);
  view.addEventListener('pointerup', onUp);
  view.addEventListener('pointercancel', onUp);
  return () => {
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('keyup', onKey);
    window.removeEventListener('blur', onBlur);
    view.removeEventListener('pointerdown', onDown, { capture: true });
    view.removeEventListener('pointermove', onMove);
    view.removeEventListener('pointerup', onUp);
    view.removeEventListener('pointercancel', onUp);
  };
}
