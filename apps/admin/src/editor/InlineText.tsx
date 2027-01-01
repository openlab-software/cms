import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import type { BlockType } from '@/lib/api';
import { blockElement, elementOf, textsOf, writeText } from './blockText';
import * as css from './editor.css';
import { useEditor } from './store';
import { find } from './tree';

/** O que o campo copia do texto original para ficar no lugar dele. */
const COPIED = [
  'fontFamily',
  'fontWeight',
  'fontStyle',
  'color',
  'textAlign',
  'textTransform',
] as const;
const SCALED = [
  'fontSize',
  'lineHeight',
  'letterSpacing',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
] as const;

/**
 * Edição do texto no próprio canvas: um campo transparente sobre o texto, com a mesma
 * letra. O original fica invisível embaixo e continua a ocupar o espaço, então a página
 * se ajeita enquanto a pessoa digita.
 */
export function InlineText({ types }: { types: Map<string, BlockType> }) {
  const editing = useEditor((state) => state.editing);
  const doc = useEditor((state) => state.doc);
  const scale = useEditor((state) => state.scale);
  const breakpoint = useEditor((state) => state.breakpoint);
  const change = useEditor((state) => state.change);
  const edit = useEditor((state) => state.edit);
  const field = useRef<HTMLTextAreaElement>(null);
  const [look, setLook] = useState<CSSProperties | null>(null);

  const node = editing && doc ? find(doc.tree, editing.id) : undefined;
  const texts = node ? textsOf(types.get(node.type)?.propsSchema, node.props) : [];
  const text = texts.find(
    (candidate) => candidate.path.join('.') === editing?.path.join('.'),
  );
  const origin = document.querySelector<HTMLElement>('[data-guides]');

  useLayoutEffect(() => {
    if (!editing || !text || !origin) {
      setLook(null);
      return;
    }
    const block = blockElement(editing.id);
    if (!block) return;
    const element = elementOf(block, texts, editing.path);
    const measured = element ?? block;
    const measure = () => {
      const box = measured.getBoundingClientRect();
      const corner = origin.getBoundingClientRect();
      const computed = getComputedStyle(measured);
      const style: Record<string, string | number> = {
        left: box.left - corner.left,
        top: box.top - corner.top,
        // a folga evita que o arredondamento quebre a última palavra
        width: box.width + 2,
        minHeight: box.height,
      };
      for (const name of COPIED) style[name] = computed[name];
      for (const name of SCALED) {
        const pixels = parseFloat(computed[name]);
        if (Number.isFinite(pixels)) style[name] = `${pixels * scale}px`;
      }
      setLook(style as CSSProperties);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(measured);
    if (element) element.style.visibility = 'hidden';
    return () => {
      observer.disconnect();
      if (element) element.style.visibility = '';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, doc, scale, breakpoint, origin]);

  const isOpen = !!look;
  useLayoutEffect(() => {
    if (!isOpen) return;
    field.current?.focus({ preventScroll: true });
    field.current?.select();
  }, [isOpen, editing]);
  useLayoutEffect(() => {
    if (!field.current) return;
    field.current.style.height = 'auto';
    field.current.style.height = `${field.current.scrollHeight}px`;
  }, [text?.value, look]);

  if (!editing || !text || !look || !origin) return null;
  return createPortal(
    <textarea
      ref={field}
      className={css.inlineText}
      style={look}
      rows={1}
      aria-label="Texto do bloco"
      value={text.value}
      onChange={(event) => {
        const typed = event.target.value;
        const value = text.isMultiline ? typed : typed.replace(/\n/g, ' ');
        change(
          (draft) => writeText(find(draft.tree, editing.id)!, editing.path, value),
          `text:${editing.id}:${editing.path.join('.')}`,
        );
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        const isDone =
          event.key === 'Escape' ||
          (event.key === 'Enter' &&
            (!text.isMultiline || event.ctrlKey || event.metaKey));
        if (!isDone || event.nativeEvent.isComposing) return;
        event.preventDefault();
        edit(null);
      }}
      onBlur={() => edit(null)}
      onClick={(event) => event.stopPropagation()}
    />,
    origin,
  );
}
