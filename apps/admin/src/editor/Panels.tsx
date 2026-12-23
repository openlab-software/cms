import { PointerSensor, useDraggable } from '@dnd-kit/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DEFAULT_BREAKPOINTS } from '@cms/layout-engine';
import { ArrowDown, ArrowUp, Copy, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { api, type BlockLayout, type BlockNode, type BlockType, type DataSource, type ReviewEntry, type VersionSummary } from '../lib/api';
import { Badge, Button, Check, ErrorBox, Field, IconButton, SelectField, s, statusTone } from '../ui/components';
import { Input } from '@openlab-ui/react';
import { SchemaForm } from '../ui/SchemaForm';
import { blockIcon } from './blockIcons';
import * as css from './editor.css';
import { ROOT, selectedNode, useEditor, type Kind } from './store';
import { find, locate, walk } from './tree';

const CATEGORY: Record<string, string> = { LAYOUT: 'Estrutura', CONTENT: 'Conteúdo', MEDIA: 'Mídia', DATA: 'Dados', NAV: 'Navegação', FORM: 'Formulários' };
/** Nome de cada estado de versão (`status` do content-service). */
export const STATUS: Record<string, string> = {
  DRAFT: 'Rascunho', IN_REVIEW: 'Em revisão', APPROVED: 'Aprovada', SCHEDULED: 'Agendada', PUBLISHED: 'Publicada', SUPERSEDED: 'Substituída', UNPUBLISHED: 'Retirada do ar',
};
const HIDDEN_FROM_PALETTE = new Set(['SLOT']);

/* ------------------------------------------------------------------ paleta */

const SENSORS = [PointerSensor]; // sem o sensor de teclado: Enter e espaço adicionam o bloco, como o clique
const plain = (x: string) => x.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function PaletteItem({ t, onAdd }: { t: BlockType; onAdd: () => void }) {
  const { ref } = useDraggable({ id: `new:${t.code}`, data: { kind: 'new', type: t.code }, sensors: SENSORS });
  const Icon = blockIcon(t);
  return (
    <button type="button" ref={ref} className={css.paletteItem} onClick={onAdd} title={t.pluginId ? `${t.name} (plugin ${t.pluginId})` : undefined}>
      <Icon size={20} strokeWidth={1.5} aria-hidden /><span>{t.name}</span>
    </button>
  );
}

export function Palette({ types, onAdded }: { types: BlockType[]; onAdded: () => void }) {
  const insert = useEditor((st) => st.insert);
  const doc = useEditor((st) => st.doc);
  const selected = useEditor(selectedNode);
  const [query, setQuery] = useState('');
  const q = plain(query.trim());
  const byCat = new Map<string, BlockType[]>();
  for (const t of types.filter((x) => x.enabledForSite && !HIDDEN_FROM_PALETTE.has(x.code) && plain(`${x.name} ${CATEGORY[x.category] ?? ''}`).includes(q))) {
    (byCat.get(t.category) ?? byCat.set(t.category, []).get(t.category)!).push(t);
  }
  /** Clique/Enter: dentro do contêiner selecionado; com outro bloco selecionado, logo depois dele; senão, no fim da página. */
  const add = (t: BlockType) => {
    const at = doc && selected ? locate(doc.tree, selected.id) : undefined;
    if (selected && types.find((x) => x.code === selected.type)?.isContainer) insert(t, selected.id, selected.children?.length ?? 0);
    else if (at) insert(t, at.parentId, at.index + 1);
    else insert(t, ROOT, doc?.tree.length ?? 0);
    onAdded();
  };
  return (
    <div className={css.stack}>
      <div className={css.search}>
        <Search size={16} aria-hidden />
        <Input type="search" aria-label="Buscar blocos" placeholder="Buscar blocos" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {byCat.size === 0 && <p className={s.help}>Nenhum bloco com “{query}”.</p>}
      {[...byCat].map(([cat, list]) => (
        <section key={cat} className={css.group} aria-label={CATEGORY[cat] ?? cat}>
          <h2 className={css.sectionTitle}>{CATEGORY[cat] ?? cat}</h2>
          <div className={css.paletteGrid}>{list.map((t) => <PaletteItem key={t.code} t={t} onAdd={() => add(t)} />)}</div>
        </section>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ estrutura */

/** Trecho do conteúdo que ajuda a diferenciar blocos do mesmo tipo. */
const excerpt = (n: BlockNode) => { const v = n.props.text ?? n.props.label ?? n.props.title ?? n.props.alt ?? n.props.brand; return typeof v === 'string' ? v.trim().slice(0, 60) : ''; };

export function Outline({ types }: { types: Map<string, BlockType> }) {
  const doc = useEditor((st) => st.doc);
  const selectedId = useEditor((st) => st.selected);
  const select = useEditor((st) => st.select);
  if (!doc) return null;
  const rows: { n: BlockNode; depth: number }[] = [];
  walk(doc.tree, (n, depth) => rows.push({ n, depth }));
  if (rows.length === 0) return <p className={s.help}>Os blocos da página aparecem aqui, na ordem em que o site os mostra.</p>;
  return (
    <div>
      {rows.map(({ n, depth }) => {
        const Icon = blockIcon(types.get(n.type));
        const text = excerpt(n);
        return (
          <button key={n.id} type="button" className={css.outlineItem} data-selected={n.id === selectedId} data-hidden={!!n.hidden} aria-current={n.id === selectedId || undefined}
            style={{ paddingLeft: 8 + depth * 16 }} onClick={() => {
              select(n.id);
              document.querySelector(`[data-b="${CSS.escape(n.id)}"]`)?.scrollIntoView({ block: 'nearest' });
            }}>
            <Icon size={14} aria-hidden />
            <span className={css.outlineLabel}>{types.get(n.type)?.name ?? n.type}{n.hidden ? ' (oculto)' : ''}{text && <span className={css.outlineText}> {text}</span>}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ inspetor do bloco */

const BP_LABEL: Record<string, string> = { xs: 'Celular', md: 'Tablet', lg: 'Desktop' };

export function BlockInspector({ types, sources, editable }: { types: Map<string, BlockType>; sources: DataSource[]; editable: boolean }) {
  const n = useEditor(selectedNode);
  const bp = useEditor((st) => st.breakpoint);
  const change = useEditor((st) => st.change);
  const remove = useEditor((st) => st.remove);
  const duplicate = useEditor((st) => st.duplicate);
  const shift = useEditor((st) => st.shift);
  const doc = useEditor((st) => st.doc);
  if (!n || !doc) return <p className={s.help}>Selecione um bloco no canvas ou na estrutura para ver e mudar as propriedades dele.</p>;
  const at = locate(doc.tree, n.id)!;
  const t = types.get(n.type);
  const cols = DEFAULT_BREAKPOINTS.find((b) => b.code === bp)?.gridColumns ?? 12;
  const layout: BlockLayout = n.layout?.[bp] ?? {};
  const setLayout = (patch: Partial<BlockLayout> | null) => change((d) => {
    const x = find(d.tree, n.id)!;
    x.layout ??= {};
    if (patch === null) delete x.layout[bp];
    else x.layout[bp] = { ...(x.layout[bp] ?? {}), ...patch };
  });
  const num = (v: string) => (v === '' ? null : Math.max(1, Math.min(cols, Number(v))));
  const Icon = blockIcon(t);
  return (
    <div className={css.stack}>
      <div className={css.inspectorHead}>
        <h2 className={css.inspectorName}><Icon size={16} aria-hidden /><span className={css.outlineLabel}>{t?.name ?? n.type}</span>{n.locked && <Badge tone="warn">travado</Badge>}</h2>
        {editable && (
          <div className={css.actions} role="group" aria-label="Ações do bloco">
            <IconButton icon={ArrowUp} label="Mover para cima" isDisabled={!!n.locked || at.index === 0} onPress={() => shift(n.id, -1)} />
            <IconButton icon={ArrowDown} label="Mover para baixo" isDisabled={!!n.locked || at.index === at.list.length - 1} onPress={() => shift(n.id, 1)} />
            <IconButton icon={Copy} label="Duplicar" onPress={() => duplicate(n.id)} />
            <IconButton icon={Trash2} label="Remover" shortcut="Delete" isDisabled={!!n.locked} onPress={() => remove(n.id)} />
          </div>
        )}
      </div>
      <section className={css.section} aria-label="Conteúdo">
        <h3 className={css.sectionTitle}>Conteúdo{t?.pluginId ? ` · plugin ${t.pluginId}` : ''}</h3>
        {t && <SchemaForm key={n.id} schema={t.propsSchema} value={n.props} skip={n.type === 'SLOT' ? ['slotKey', 'allow'] : []}
          onChange={(v) => change((d) => { find(d.tree, n.id)!.props = v; })} />}
        {t?.supportsDataSource && (
          <SelectField label="Fonte de dados" value={n.dataSourceId ?? ''} onChange={(v) => change((d) => { find(d.tree, n.id)!.dataSourceId = v || null; })}
            options={[{ value: '', label: '— escolha —' }, ...sources.map((ds) => ({ value: ds.id, label: `${ds.name} (${ds.resultShape === 'SINGLE' ? 'item da URL' : 'lista'})` }))]} />
        )}
      </section>
      <section className={css.section} aria-label="Layout">
        <h3 className={css.sectionTitle}>Layout em {BP_LABEL[bp].toLowerCase()} ({cols} colunas)</h3>
        <p className={s.help}>Vale deste tamanho de tela para cima, até ser redefinido num maior. Vazio = ocupa a largura toda.</p>
        <div className={css.pair}>
          <Field label="Largura" type="number" value={layout.colSpan == null ? '' : String(layout.colSpan)} onChange={(v) => setLayout({ colSpan: num(v) })} />
          <Field label="Coluna inicial" type="number" value={layout.colStart == null ? '' : String(layout.colStart)} onChange={(v) => setLayout({ colStart: num(v) })} />
          <Field label="Ordem" type="number" value={layout.order == null ? '' : String(layout.order)} onChange={(v) => setLayout({ order: v === '' ? null : Number(v) })} />
        </div>
        {n.layout?.[bp] && <div><Button onPress={() => setLayout(null)}>Herdar do tamanho menor</Button></div>}
      </section>
      <section className={css.section} aria-label="Visibilidade">
        <h3 className={css.sectionTitle}>Visibilidade</h3>
        <Check isSelected={layout.visible !== false} onChange={(v) => setLayout({ visible: v ? null : false })}>Visível em {BP_LABEL[bp].toLowerCase()}</Check>
        <Check isSelected={!n.hidden} onChange={(v) => change((d) => { find(d.tree, n.id)!.hidden = !v; })}>Publicar este bloco</Check>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ revisão: histórico e comentários */

const ENTRY: Record<string, string> = {
  COMMENT: 'comentou', APPROVED: 'aprovou', CHANGES_REQUESTED: 'pediu alterações', SUBMITTED: 'enviou para revisão', SCHEDULED: 'agendada para', PUBLISHED: 'publicou',
};

export function ReviewPanel({ kind, versionId, types }: { kind: Kind; versionId: string; types: Map<string, BlockType> }) {
  const qc = useQueryClient();
  const doc = useEditor((st) => st.doc);
  const selected = useEditor(selectedNode);
  const select = useEditor((st) => st.select);
  const [body, setBody] = useState('');
  const [onBlock, setOnBlock] = useState(true);
  const entries = useQuery({ queryKey: ['review', versionId], queryFn: () => api<ReviewEntry[]>(`/versions/${kind}/${versionId}/comments`) });
  const add = useMutation({
    mutationFn: () => api(`/versions/${kind}/${versionId}/comments`, { method: 'POST', body: { body, blockId: onBlock && selected ? selected.id : '' } }),
    onSuccess: () => { setBody(''); void qc.invalidateQueries({ queryKey: ['review', versionId] }); },
  });
  return (
    <div className={css.stack}>
      {(entries.data ?? []).length === 0 && <span className={s.help}>Sem comentários nesta versão.</span>}
      {(entries.data ?? []).map((e) => {
        const b = e.blockId && doc ? find(doc.tree, e.blockId) : undefined;
        return (
          <div key={e.id} className={css.entry}>
            <div><strong>{e.author || 'agendador'}</strong> {ENTRY[e.kind] ?? e.kind}{e.kind === 'SCHEDULED' ? ` ${new Date(e.body).toLocaleString('pt-BR')}` : ''}
              {' '}<span className={s.help}>{new Date(e.createdAt).toLocaleString('pt-BR')}</span></div>
            {e.kind !== 'SCHEDULED' && e.body && <div>{e.body}</div>}
            {b && <button className={css.outlineItem} onClick={() => select(b.id)}>No bloco {types.get(b.type)?.name ?? b.type}</button>}
          </div>
        );
      })}
      <Field label="Novo comentário" multiline value={body} onChange={setBody} />
      {selected && <Check isSelected={onBlock} onChange={setOnBlock}>Sobre o bloco selecionado ({types.get(selected.type)?.name})</Check>}
      <div><Button onPress={() => add.mutate()} isDisabled={!body.trim() || add.isPending}>Comentar</Button></div>
      <ErrorBox error={add.error ?? entries.error} />
    </div>
  );
}

/* ------------------------------------------------------------------ versões */

export function VersionsPanel({ kind, itemId, onRestored }: { kind: Kind; itemId: string; onRestored: () => void }) {
  const qc = useQueryClient();
  const versions = useQuery({ queryKey: ['versions', kind, itemId], queryFn: () => api<{ items: VersionSummary[] }>(`/items/${kind}/${itemId}/versions`) });
  const restore = useMutation({
    mutationFn: (v: VersionSummary) => api(`/versions/${kind}/${v.id}/transitions`, { method: 'POST', body: { action: 'RESTORE' } }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['versions', kind, itemId] }); onRestored(); },
  });
  return (
    <div className={css.stack}>
      {(versions.data?.items ?? []).map((v) => (
        <div key={v.id} className={css.entry}>
          <div className={s.row}><strong>v{v.versionNumber}</strong><Badge tone={statusTone(v.status)}>{STATUS[v.status] ?? v.status}</Badge></div>
          <div className={s.help}>{v.createdBy || '—'} · {v.createdAt ? new Date(v.createdAt).toLocaleString('pt-BR') : ''}{v.changeNote ? ` · ${v.changeNote}` : ''}</div>
          {['PUBLISHED', 'SUPERSEDED', 'UNPUBLISHED'].includes(v.status) && (
            <Button variant="ghost" onPress={() => restore.mutate(v)}>Criar rascunho a partir desta</Button>
          )}
        </div>
      ))}
      <ErrorBox error={restore.error ?? versions.error} />
    </div>
  );
}
