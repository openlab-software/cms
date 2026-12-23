import { useDraggable } from '@dnd-kit/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DEFAULT_BREAKPOINTS } from '@cms/layout-engine';
import { useState } from 'react';
import { api, type BlockLayout, type BlockType, type DataSource, type ReviewEntry, type VersionSummary } from '../lib/api';
import { Badge, Button, Check, ErrorBox, Field, SelectField, s, statusTone } from '../ui/components';
import { SchemaForm } from '../ui/SchemaForm';
import * as css from './editor.css';
import { ROOT, selectedNode, useEditor, type Kind } from './store';
import { find, walk } from './tree';

const CATEGORY: Record<string, string> = { LAYOUT: 'Estrutura', CONTENT: 'Conteúdo', MEDIA: 'Mídia', DATA: 'Dados', NAV: 'Navegação', FORM: 'Formulários' };
const HIDDEN_FROM_PALETTE = new Set(['SLOT']);

/* ------------------------------------------------------------------ paleta */

function PaletteItem({ t, onAdd }: { t: BlockType; onAdd: () => void }) {
  const { ref } = useDraggable({ id: `new:${t.code}`, data: { kind: 'new', type: t.code } });
  return (
    <div ref={ref} className={css.paletteItem} role="button" tabIndex={0} title="Arraste para o canvas ou clique para adicionar"
      onKeyDown={(e) => { if (e.key === 'Enter') onAdd(); }} onDoubleClick={onAdd}>
      <span aria-hidden>＋</span><span style={{ flex: 1 }}>{t.name}</span>
      {t.pluginId && <span className={s.help}>{t.pluginId.replace(/^cms\./, '')}</span>}
    </div>
  );
}

export function Palette({ types }: { types: BlockType[] }) {
  const insert = useEditor((st) => st.insert);
  const doc = useEditor((st) => st.doc);
  const selected = useEditor(selectedNode);
  const byCat = new Map<string, BlockType[]>();
  for (const t of types.filter((x) => x.enabledForSite && !HIDDEN_FROM_PALETTE.has(x.code))) (byCat.get(t.category) ?? byCat.set(t.category, []).get(t.category)!).push(t);
  /** Clique duplo/Enter: adiciona dentro do contêiner selecionado, senão no fim da página. */
  const add = (t: BlockType) => {
    const typeOf = (code: string) => types.find((x) => x.code === code);
    if (selected && typeOf(selected.type)?.isContainer) insert(t, selected.id, selected.children?.length ?? 0);
    else insert(t, ROOT, doc?.tree.length ?? 0);
  };
  return (
    <div>
      <div className={css.sectionTitle}>Blocos</div>
      <p className={s.help}>Arraste para o canvas. Duplo clique adiciona no bloco selecionado.</p>
      {[...byCat].map(([cat, list]) => (
        <div key={cat} style={{ display: 'grid', gap: 6, marginBottom: 10 }}>
          <div className={css.sectionTitle}>{CATEGORY[cat] ?? cat}</div>
          {list.map((t) => <PaletteItem key={t.code} t={t} onAdd={() => add(t)} />)}
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ estrutura */

export function Outline({ types }: { types: Map<string, BlockType> }) {
  const doc = useEditor((st) => st.doc);
  const selectedId = useEditor((st) => st.selected);
  const select = useEditor((st) => st.select);
  if (!doc) return null;
  const rows: { id: string; label: string; depth: number }[] = [];
  walk(doc.tree, (n, depth) => rows.push({ id: n.id, label: types.get(n.type)?.name ?? n.type, depth }));
  return (
    <div>
      <div className={css.sectionTitle}>Estrutura</div>
      {rows.length === 0 && <span className={s.help}>Página vazia.</span>}
      {rows.map((r) => (
        <button key={r.id} className={css.outlineItem} data-selected={r.id === selectedId} style={{ paddingLeft: 6 + r.depth * 14 }} onClick={() => select(r.id)}>
          {r.label}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ inspetor do bloco */

const BP_LABEL: Record<string, string> = { xs: 'Celular', md: 'Tablet', lg: 'Desktop' };

export function BlockInspector({ types, sources }: { types: Map<string, BlockType>; sources: DataSource[] }) {
  const n = useEditor(selectedNode);
  const bp = useEditor((st) => st.breakpoint);
  const change = useEditor((st) => st.change);
  const remove = useEditor((st) => st.remove);
  const duplicate = useEditor((st) => st.duplicate);
  if (!n) return <p className={s.help}>Selecione um bloco no canvas ou na estrutura.</p>;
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
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div className={s.row}><strong>{t?.name ?? n.type}</strong>{t?.pluginId && <Badge>{t.pluginId}</Badge>}{n.locked && <Badge tone="warn">travado</Badge>}</div>
      {t && <SchemaForm schema={t.propsSchema} value={n.props} skip={n.type === 'SLOT' ? ['slotKey', 'allow'] : []}
        onChange={(v) => change((d) => { find(d.tree, n.id)!.props = v; })} />}
      {t?.supportsDataSource && (
        <SelectField label="Fonte de dados" value={n.dataSourceId ?? ''} onChange={(v) => change((d) => { find(d.tree, n.id)!.dataSourceId = v || null; })}
          options={[{ value: '', label: '— escolha —' }, ...sources.map((ds) => ({ value: ds.id, label: `${ds.name} (${ds.resultShape === 'SINGLE' ? 'item da URL' : 'lista'})` }))]} />
      )}
      <div className={css.sectionTitle}>Layout · {BP_LABEL[bp]} ({cols} colunas)</div>
      <p className={s.help}>Vale deste tamanho de tela para cima, até ser redefinido num maior. Vazio = ocupa a largura toda.</p>
      <div className={s.grid} style={{ gridTemplateColumns: '1fr 1fr' }}>
        <Field label="Largura (colunas)" type="number" value={layout.colSpan == null ? '' : String(layout.colSpan)} onChange={(v) => setLayout({ colSpan: num(v) })} />
        <Field label="Coluna inicial" type="number" value={layout.colStart == null ? '' : String(layout.colStart)} onChange={(v) => setLayout({ colStart: num(v) })} />
        <Field label="Ordem" type="number" value={layout.order == null ? '' : String(layout.order)} onChange={(v) => setLayout({ order: v === '' ? null : Number(v) })} />
      </div>
      <Check isSelected={layout.visible !== false} onChange={(v) => setLayout({ visible: v ? null : false })}>Visível em {BP_LABEL[bp].toLowerCase()}</Check>
      {n.layout?.[bp] && <div><Button variant="ghost" onPress={() => setLayout(null)}>Herdar do tamanho menor</Button></div>}
      <Check isSelected={!n.hidden} onChange={(v) => change((d) => { find(d.tree, n.id)!.hidden = !v; })}>Publicar este bloco</Check>
      <div className={s.row}>
        <Button onPress={() => duplicate(n.id)}>Duplicar</Button>
        <Button variant="danger" isDisabled={!!n.locked} onPress={() => remove(n.id)}>Remover</Button>
      </div>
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
    <div style={{ display: 'grid', gap: 10 }}>
      {(entries.data ?? []).length === 0 && <span className={s.help}>Sem comentários nesta versão.</span>}
      {(entries.data ?? []).map((e) => {
        const b = e.blockId && doc ? find(doc.tree, e.blockId) : undefined;
        return (
          <div key={e.id} className={css.entry}>
            <div><strong>{e.author || 'agendador'}</strong> {ENTRY[e.kind] ?? e.kind}{e.kind === 'SCHEDULED' ? ` ${new Date(e.body).toLocaleString('pt-BR')}` : ''}
              {' '}<span className={s.help}>{new Date(e.createdAt).toLocaleString('pt-BR')}</span></div>
            {e.kind !== 'SCHEDULED' && e.body && <div>{e.body}</div>}
            {b && <button className={css.outlineItem} onClick={() => select(b.id)}>↳ no bloco {types.get(b.type)?.name ?? b.type}</button>}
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
    <div style={{ display: 'grid', gap: 8 }}>
      {(versions.data?.items ?? []).map((v) => (
        <div key={v.id} className={css.entry}>
          <div className={s.row}><strong>v{v.versionNumber}</strong><Badge tone={statusTone(v.status)}>{v.status}</Badge></div>
          <div className={s.help}>{v.createdBy || '—'} · {v.createdAt ? new Date(v.createdAt).toLocaleString('pt-BR') : ''}{v.changeNote ? ` · ${v.changeNote}` : ''}</div>
          {['PUBLISHED', 'SUPERSEDED', 'UNPUBLISHED'].includes(v.status) && (
            <Button variant="ghost" onPress={() => restore.mutate(v)}>Criar rascunho a partir desta</Button>
          )}
        </div>
      ))}
      <ErrorBox error={restore.error} />
    </div>
  );
}
