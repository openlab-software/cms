import type { CSSProperties, ReactNode } from 'react';
import { ICONS } from './icons';

export interface BlockProps {
  id: string;
  props: Record<string, unknown>;
  ctx?: { mode?: string; locale?: string };
}
export type Item = Record<string, unknown>;

/** O valor como texto; ausente vira texto vazio. */
export const textOf = (value: unknown) => (value == null ? '' : String(value).trim());
export const itemsOf = (value: unknown): Item[] =>
  Array.isArray(value) ? value.filter((item) => item && typeof item === 'object') : [];
export const linesOf = (value: unknown) =>
  textOf(value)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
/** Só destinos seguros viram link: "javascript:" e parecidos levam para lugar nenhum. */
export const safeHref = (value: unknown) => {
  const href = textOf(value);
  return /^(https?:|mailto:|tel:|\/|#)/i.test(href) ? href : '#';
};

/** Parágrafos separados por uma linha em branco. */
export const Paragraphs = ({ text }: { text: unknown }) => (
  <>
    {textOf(text)
      .split(/\n\s*\n/)
      .filter(Boolean)
      .map((paragraph, i) => (
        <p key={i}>{paragraph}</p>
      ))}
  </>
);

/** Título e texto opcionais que abrem um bloco. */
export function BlockHead({ props }: { props: Item }) {
  const title = textOf(props.title);
  const text = textOf(props.text);
  if (!title && !text) return null;
  return (
    <div className="cms-head">
      {title && <h2>{title}</h2>}
      {text && <p>{text}</p>}
    </div>
  );
}

/** Grade que perde colunas sozinha quando falta largura, também dentro de uma coluna. */
export function Grid({
  columns,
  minimum = 200,
  as: Tag = 'ul',
  className = '',
  children,
}: {
  columns: unknown;
  minimum?: number;
  as?: 'ul' | 'ol' | 'div' | 'dl';
  className?: string;
  children: ReactNode;
}) {
  const style = {
    '--columns': Number(columns) || 3,
    '--minimum': `${minimum}px`,
  } as CSSProperties;
  return (
    <Tag className={`cms-grid ${className}`} style={style}>
      {children}
    </Tag>
  );
}

export function BlockIcon({ name, size = 24 }: { name: unknown; size?: number }) {
  const Icon = ICONS[textOf(name)]?.icon;
  return Icon ? <Icon size={size} strokeWidth={1.75} aria-hidden /> : null;
}

export function Action({
  id,
  label,
  href,
  variant = 'PRIMARY',
}: {
  id: string;
  label: unknown;
  href: unknown;
  variant?: string;
}) {
  if (!textOf(label)) return null;
  return (
    <a
      className="cms-button"
      data-variant={variant}
      href={safeHref(href)}
      data-track={`button:${id}`}
    >
      {textOf(label)}
    </a>
  );
}

/** Os dois botões que vários blocos oferecem; sem texto, o botão não aparece. */
export function Actions({ id, props }: { id: string; props: Item }) {
  if (!textOf(props.buttonLabel) && !textOf(props.secondLabel)) return null;
  return (
    <div className="cms-actions">
      <Action id={id} label={props.buttonLabel} href={props.buttonHref} />
      <Action
        id={id}
        label={props.secondLabel}
        href={props.secondHref}
        variant="SECONDARY"
      />
    </div>
  );
}

export function Picture({
  src,
  alt,
  ratio,
}: {
  src: unknown;
  alt?: unknown;
  ratio?: unknown;
}) {
  if (!textOf(src)) return null;
  const isFixed = !!textOf(ratio) && ratio !== 'AUTO';
  return (
    <img
      className="cms-picture"
      src={textOf(src)}
      alt={textOf(alt)}
      loading="lazy"
      decoding="async"
      style={isFixed ? { aspectRatio: textOf(ratio) } : undefined}
    />
  );
}

/** Só no editor: diz o que falta. No site, um bloco incompleto não mostra nada. */
export const Missing = ({
  ctx: context,
  children,
}: Pick<BlockProps, 'ctx'> & {
  children: ReactNode;
}) => (context?.mode === 'canvas' ? <div className="cms-missing">{children}</div> : null);
