import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';
import type { RenderContext } from './index';

/**
 * Peças que os blocos dos plugins do build dividem: textos, cartões, filtros e
 * formulários que chamam o backend do plugin. A aparência vem do tema (ui.css).
 */

export type Item = Record<string, unknown> & { id: string; slug: string };
export interface ListData {
  items?: Item[];
  total?: number;
  detailBasePath?: string;
}

export const textOf = (value: unknown) => (value == null ? '' : String(value).trim());
export const listOf = <Entry = Record<string, unknown>,>(value: unknown): Entry[] =>
  Array.isArray(value) ? (value as Entry[]) : [];
/** "javascript:" e parecidos não viram link. */
export const safeHref = (value: unknown) => {
  const href = textOf(value);
  return /^(https?:|mailto:|tel:|\/|#)/i.test(href) ? href : undefined;
};
export const money = (value: unknown, locale = 'pt-BR') =>
  new Intl.NumberFormat(locale, { style: 'currency', currency: 'BRL' }).format(
    Number(value) || 0,
  );
export const dateOf = (
  value: unknown,
  locale = 'pt-BR',
  options: Intl.DateTimeFormatOptions = { dateStyle: 'long' },
) => {
  const date = new Date(textOf(value));
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(locale, {
    timeZone: 'America/Sao_Paulo',
    ...options,
  }).format(date);
};
export const hrefOf = (data: ListData | undefined, item: Item) =>
  `${data?.detailBasePath ?? ''}/${item.slug}`;

/* ---------- texto corrido ---------- */

const INLINE = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
function inline(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let end = 0;
  for (const match of text.matchAll(INLINE)) {
    parts.push(text.slice(end, match.index));
    const [whole, bold, label, href] = match;
    parts.push(
      bold ? (
        <strong key={match.index}>{bold}</strong>
      ) : (
        <a key={match.index} href={safeHref(href)}>
          {label}
        </a>
      ),
    );
    end = match.index + whole.length;
  }
  return [...parts, text.slice(end)];
}

/** Título, lista, **negrito** e [link](/endereco); o resto é parágrafo, sem HTML. */
export function Prose({ text }: { text: unknown }) {
  const chunks = textOf(text)
    .split(/\n\s*\n/)
    .filter(Boolean);
  return (
    <div className="cms-prose cms-kit-prose">
      {chunks.map((chunk, index) => {
        const lines = chunk.split('\n').map((line) => line.trim());
        if (lines[0].startsWith('### ')) return <h3 key={index}>{lines[0].slice(4)}</h3>;
        if (lines[0].startsWith('## ')) return <h2 key={index}>{lines[0].slice(3)}</h2>;
        if (lines.every((line) => line.startsWith('- ')))
          return (
            <ul key={index}>
              {lines.map((line, position) => (
                <li key={position}>{inline(line.slice(2))}</li>
              ))}
            </ul>
          );
        return <p key={index}>{inline(lines.join(' '))}</p>;
      })}
    </div>
  );
}
export const PROSE_HELP =
  'Linha em branco separa parágrafos. "## " faz um título e "- " uma lista.';

/* ---------- listas ---------- */

export function Listing({
  heading,
  columns,
  isEmpty,
  emptyMessage,
  before,
  children,
}: {
  heading?: unknown;
  columns?: unknown;
  isEmpty: boolean;
  emptyMessage: string;
  before?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="cms-kit">
      {textOf(heading) && <h2>{textOf(heading)}</h2>}
      {before}
      {isEmpty ? (
        <p className="cms-kit-muted">{emptyMessage}</p>
      ) : (
        <ul
          className="cms-kit-grid"
          style={{ ['--cols' as string]: String(Number(columns) || 3) }}
        >
          {children}
        </ul>
      )}
    </section>
  );
}

export function Card({
  title,
  href,
  imageUrl,
  tag,
  text,
  meta,
  children,
}: {
  title: unknown;
  href?: string;
  imageUrl?: unknown;
  tag?: unknown;
  text?: unknown;
  meta?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li className="cms-kit-card">
      {safeHref(imageUrl) && <img src={safeHref(imageUrl)} alt="" loading="lazy" />}
      <div className="cms-kit-card-body">
        {textOf(tag) && <span className="cms-kit-tag">{textOf(tag)}</span>}
        <h3>{href ? <a href={href}>{textOf(title)}</a> : textOf(title)}</h3>
        {textOf(text) && <p>{textOf(text)}</p>}
        {meta && <p className="cms-kit-muted">{meta}</p>}
        {children}
      </div>
    </li>
  );
}

/* ---------- formulários ---------- */

export interface FormField {
  name: string;
  label: string;
  type?: InputHTMLAttributes<HTMLInputElement>['type'] | 'textarea' | 'select';
  options?: { value: string; label: string }[];
  isRequired?: boolean;
  autoComplete?: string;
  min?: string | number;
  max?: string | number;
  placeholder?: string;
}

function Input({ field, id }: { field: FormField; id: string }) {
  const { name, isRequired: required, placeholder } = field;
  if (field.type === 'textarea')
    return <textarea id={id} name={name} rows={3} required={required} maxLength={1000} />;
  if (field.type === 'select')
    return (
      <select id={id} name={name} required={required}>
        {(field.options ?? []).map(({ value, label }) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    );
  const { type, min, max, autoComplete } = field;
  return (
    <input
      {...{ id, name, required, placeholder, type, min, max, autoComplete }}
      maxLength={200}
    />
  );
}
export function Fields({ fields }: { fields: FormField[] }) {
  const prefix = useId();
  return fields.map((field) => (
    <div key={field.name} className="cms-kit-field">
      <label htmlFor={prefix + field.name}>{field.label}</label>
      <Input field={field} id={prefix + field.name} />
    </div>
  ));
}

/** Filtros na barra de endereço: o servidor devolve a lista já filtrada. */
export function Filters({
  fields,
  buttonLabel = 'Filtrar',
  className = '',
}: {
  fields: FormField[];
  buttonLabel?: string;
  className?: string;
}) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    for (const [name, value] of new URLSearchParams(location.search)) {
      const field = form.current?.elements.namedItem(name);
      if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement)
        field.value = value;
    }
  }, []);
  return (
    <form ref={form} className={`cms-kit-form ${className}`} method="get" role="search">
      <Fields fields={fields} />
      <button type="submit" className="cms-button">
        {buttonLabel}
      </button>
    </form>
  );
}

/** Parâmetros do endereço; vazios no servidor e no primeiro desenho. */
export function useQueryParams() {
  const [params, setParams] = useState(() => new URLSearchParams());
  useEffect(() => setParams(new URLSearchParams(location.search)), []);
  return params;
}
/** Um filtro como links, para poucas opções: troca só este parâmetro do endereço. */
export function FilterLinks({
  name,
  label,
  all,
  options,
  className,
}: {
  name: string;
  label: string;
  all: string;
  options: { value: string; label: string }[];
  className: string;
}) {
  const params = useQueryParams();
  const current = params.get(name) ?? '';
  const hrefTo = (value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    return `?${next}`;
  };
  // a lista já vem filtrada: a opção em uso pode ser a única que sobrou nela
  const isKnown = !current || options.some(({ value }) => value === current);
  const shown = isKnown ? options : [...options, { value: current, label: current }];
  return (
    <nav className={className} aria-label={label}>
      {[{ value: '', label: all }, ...shown].map((option) => (
        <a
          key={option.value}
          href={hrefTo(option.value)}
          aria-current={option.value === current ? 'true' : undefined}
        >
          {option.label}
        </a>
      ))}
    </nav>
  );
}
export const optionsOf = (values: string[]) =>
  values.map((value) => ({ value, label: value }));
export const choices = (all: string, values: string[]) => [
  { value: '', label: all },
  ...values.map((value) => ({ value, label: value })),
];
/** Valores diferentes de um campo, em ordem alfabética, para montar um filtro. */
export const valuesOf = (items: Item[] | undefined, field: string) =>
  [...new Set((items ?? []).map((item) => textOf(item[field])).filter(Boolean))].sort(
    (left, right) => left.localeCompare(right, 'pt-BR'),
  );

/** Chama uma ação pública do backend do plugin. O erro já vem escrito para a pessoa. */
export async function callPlugin<Output>(
  pluginId: string,
  action: string,
  input: Record<string, unknown>,
): Promise<Output> {
  const response = await fetch(`/api/plugins/${pluginId}/actions/${action}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ input }),
  });
  const body = (await response.json().catch(() => null)) as {
    output?: Output;
    detail?: string;
  } | null;
  // só as recusas trazem um texto para quem está no site
  const isRefusal = response.status < 500 && response.status !== 404;
  if (!response.ok || !body?.output)
    throw new Error(
      (isRefusal && body?.detail) || 'Não deu certo agora. Tente de novo em instantes.',
    );
  return body.output;
}

/** Formulário ligado a uma ação do plugin; no editor ele aparece, mas não envia. */
export function PluginForm<Output extends { message?: string }>({
  pluginId,
  action,
  context,
  fields,
  buttonLabel,
  toInput = (values) => values,
  onDone,
  children,
}: {
  pluginId: string;
  action: string;
  context: RenderContext;
  fields: FormField[];
  buttonLabel: string;
  toInput?: (values: Record<string, string>) => Record<string, unknown>;
  /** Sem ele, a mensagem da resposta toma o lugar do formulário. */
  onDone?: (output: Output, values: Record<string, string>) => void;
  children?: ReactNode;
}) {
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (context.mode === 'canvas') return;
    const values = Object.fromEntries(
      [...new FormData(event.currentTarget)].map(([name, value]) => [
        name,
        String(value),
      ]),
    );
    setIsSending(true);
    setError('');
    try {
      const output = await callPlugin<Output>(pluginId, action, toInput(values));
      if (onDone) onDone(output, values);
      else setMessage(output.message ?? 'Recebido.');
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setIsSending(false);
    }
  };
  if (message)
    return (
      <p role="status" className="cms-kit-done">
        {message}
      </p>
    );
  return (
    <form className="cms-kit-form" onSubmit={(event) => void submit(event)}>
      <Fields fields={fields} />
      {children}
      <button type="submit" className="cms-button" disabled={isSending}>
        {isSending ? 'Enviando…' : buttonLabel}
      </button>
      {error && (
        <p role="alert" className="cms-kit-error">
          {error}
        </p>
      )}
    </form>
  );
}

export const CONTACT_FIELDS: FormField[] = [
  { name: 'name', label: 'Nome', isRequired: true, autoComplete: 'name' },
  {
    name: 'email',
    label: 'E-mail',
    type: 'email',
    isRequired: true,
    autoComplete: 'email',
  },
  {
    name: 'phone',
    label: 'Telefone',
    type: 'tel',
    isRequired: true,
    autoComplete: 'tel',
  },
];
