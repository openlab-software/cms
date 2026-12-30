import type { ComponentType, ReactNode } from 'react';
import { money, safeHref, textOf } from './ui';

/**
 * O lado do painel de um plugin do build (src/admin/index.tsx): como os cadastros e as
 * consultas dele aparecem. Salvar, publicar, buscar e conferir papéis continua com o
 * core; sem este arquivo, o painel mostra a tabela e o formulário padrão.
 */

export type AdminItem = Record<string, unknown> & {
  id: string;
  slug?: string;
  status: string;
  publishedAt?: string | null;
};
export type ItemData = Record<string, unknown>;
export interface ItemsProps {
  items: AdminItem[];
  /** Ausente quando a pessoa só pode consultar. */
  onOpen?: (item: AdminItem) => void;
}
export interface FormSection {
  title: string;
  hint?: string;
  fields: string[];
  /** Vai para a coluna estreita, junto da prévia. */
  isAside?: boolean;
}
export interface CollectionAdmin {
  /** Texto do botão que cria: "Novo quarto". */
  addLabel: string;
  emptyMessage: string;
  searchLabel?: string;
  List: ComponentType<ItemsProps>;
  /** Campo do schema que não estiver em nenhuma seção aparece no fim. */
  sections: FormSection[];
  /** Mostra, enquanto a pessoa digita, como o item vai ficar. */
  Preview: ComponentType<{ data: ItemData }>;
  /** desk: prévia ao lado do texto; split: metade a metade; stage: prévia no topo. */
  layout: 'desk' | 'split' | 'stage';
  /** Valores comuns de um campo, oferecidos a um clique. */
  suggestions?: Record<string, (string | number)[]>;
}
export type Row = Record<string, unknown>;
export interface RowsProps {
  rows: Row[];
  /** Botões das ações da linha; `keys` deixa só as que fazem sentido na situação. */
  actions: (row: Row, keys?: string[]) => ReactNode;
}
export interface PluginAdmin {
  /** Pelo `code` da coleção. */
  collections?: Record<string, CollectionAdmin>;
  /** Pela `key` da ação com `view`. */
  views?: Record<string, ComponentType<RowsProps>>;
}
export const defineAdmin = (admin: PluginAdmin) => admin;

/* ---------- peças pequenas que os painéis dividem ---------- */

export const isLive = (item: AdminItem) => item.status === 'PUBLISHED';
export const numberOf = (value: unknown) => Number(value) || 0;
export const reais = (value: unknown) =>
  value == null || value === '' ? 'Sem preço' : money(value);
export const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

/** Nome do item; clicar em qualquer ponto do cartão (.plug-hit) também abre. */
export function OpenItem({
  item,
  onOpen,
  children,
}: {
  item: AdminItem;
  onOpen?: (item: AdminItem) => void;
  children?: ReactNode;
}) {
  const name = children ?? (textOf(item.title) || 'Sem nome');
  if (!onOpen) return <span className="plug-name">{name}</span>;
  return (
    <button type="button" className="plug-name plug-open" onClick={() => onOpen(item)}>
      {name}
    </button>
  );
}
export const State = ({ item }: { item: AdminItem }) => (
  <span className="plug-state" data-live={isLive(item) || undefined}>
    {isLive(item) ? 'No ar' : 'Rascunho'}
  </span>
);
/** Imagem do cadastro; sem ela, o espaço diz o que falta. */
export function Photo({ src, missing }: { src: unknown; missing?: string }) {
  const href = safeHref(src);
  return href ? (
    <img className="plug-photo" src={href} alt="" loading="lazy" />
  ) : (
    <span className="plug-photo plug-missing">{missing ?? 'Sem foto'}</span>
  );
}
/** Agrupa mantendo a ordem em que cada grupo aparece. */
export function groupBy<Entry>(entries: Entry[], keyOf: (entry: Entry) => string) {
  const groups = new Map<string, Entry[]>();
  for (const entry of entries) {
    const key = keyOf(entry);
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }
  return [...groups];
}
