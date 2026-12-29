import { useDraggable } from '@dnd-kit/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Copy, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  api,
  type BlockNode,
  type BlockType,
  type DataSource,
  type ReviewEntry,
  type VersionSummary,
} from '@/lib/api';
import { usePersonName } from '@/lib/people';
import { can } from '@/lib/session';
import {
  Badge,
  Button,
  ErrorBox,
  Field,
  IconButton,
  styles,
  statusTone,
} from '@/ui/components';
import { Input } from '@openlab-ui/react';
import { plain } from '@/lib/text';
import { PickerField, ToggleField } from '@/ui/fields';
import { SchemaForm } from '@/ui/SchemaForm';
import { blockIcon } from './blockIcons';
import { SENSORS } from './DragLayer';
import * as css from './editor.css';
import { LayoutControls } from './LayoutControls';
import { ROOT, selectedNode, useEditor, type Kind } from './store';
import { find, locate, walk } from './tree';

const CATEGORY: Record<string, string> = {
  LAYOUT: 'Estrutura',
  SHOWCASE: 'Apresentação',
  CONTENT: 'Conteúdo',
  MEDIA: 'Mídia',
  NAV: 'Navegação',
  FORM: 'Contato e formulários',
  DATA: 'Dados',
};
/** Nome de cada estado de versão (`status` do content-service). */
export const STATUS: Record<string, string> = {
  DRAFT: 'Rascunho',
  IN_REVIEW: 'Em revisão',
  APPROVED: 'Aprovada',
  SCHEDULED: 'Agendada',
  PUBLISHED: 'Publicada',
  SUPERSEDED: 'Substituída',
  DISCARDED: 'Descartada',
  UNPUBLISHED: 'Retirada do ar',
};
const HIDDEN_FROM_PALETTE = new Set(['SLOT']);

/* ------------------------------------------------------------------ paleta */

function PaletteItem({ blockType, onAdd }: { blockType: BlockType; onAdd: () => void }) {
  const { ref } = useDraggable({
    id: `new:${blockType.code}`,
    data: { kind: 'new', type: blockType.code },
    sensors: SENSORS,
  });
  const Icon = blockIcon(blockType);
  return (
    <button
      type="button"
      ref={ref}
      className={css.paletteItem}
      onClick={onAdd}
      title={
        blockType.pluginId
          ? `${blockType.name} (plugin ${blockType.pluginId})`
          : undefined
      }
    >
      <Icon size={20} strokeWidth={1.5} aria-hidden />
      <span>{blockType.name}</span>
    </button>
  );
}

export function Palette({ types, onAdded }: { types: BlockType[]; onAdded: () => void }) {
  const insert = useEditor((state) => state.insert);
  const doc = useEditor((state) => state.doc);
  const selected = useEditor(selectedNode);
  const [query, setQuery] = useState('');
  const search = plain(query.trim());
  const byCategory = new Map<string, BlockType[]>();
  for (const blockType of types.filter(
    (blockType) =>
      blockType.enabledForSite &&
      !HIDDEN_FROM_PALETTE.has(blockType.code) &&
      plain(`${blockType.name} ${CATEGORY[blockType.category] ?? ''}`).includes(search),
  )) {
    (
      byCategory.get(blockType.category) ??
      byCategory.set(blockType.category, []).get(blockType.category)!
    ).push(blockType);
  }
  const position = (category: string) => {
    const index = Object.keys(CATEGORY).indexOf(category);
    return index < 0 ? Infinity : index;
  };
  const groups = [...byCategory]
    .sort(([left], [right]) => position(left) - position(right))
    .map(
      ([category, list]) =>
        [
          category,
          list.sort((left, right) => left.name.localeCompare(right.name, 'pt-BR')),
        ] as const,
    );
  /**
   * Clique/Enter: dentro do contêiner selecionado; com outro bloco selecionado, logo
   * depois dele; senão, no fim da página.
   */
  const add = (blockType: BlockType) => {
    const at = doc && selected ? locate(doc.tree, selected.id) : undefined;
    if (
      selected &&
      types.find((blockType) => blockType.code === selected.type)?.isContainer
    )
      insert(blockType, selected.id, selected.children?.length ?? 0);
    else if (at) insert(blockType, at.parentId, at.index + 1);
    else insert(blockType, ROOT, doc?.tree.length ?? 0);
    onAdded();
  };
  return (
    <div className={css.stack}>
      <div className={css.search}>
        <Search size={16} aria-hidden />
        <Input
          type="search"
          aria-label="Buscar blocos"
          placeholder="Buscar blocos"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      {byCategory.size === 0 && (
        <p className={styles.help}>Nenhum bloco com “{query}”.</p>
      )}
      {groups.map(([category, list]) => (
        <section
          key={category}
          className={css.group}
          aria-label={CATEGORY[category] ?? category}
        >
          <h2 className={css.sectionTitle}>{CATEGORY[category] ?? category}</h2>
          <div className={css.paletteGrid}>
            {list.map((blockType) => (
              <PaletteItem
                key={blockType.code}
                blockType={blockType}
                onAdd={() => add(blockType)}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ estrutura */

/** Trecho do conteúdo que ajuda a diferenciar blocos do mesmo tipo. */
const excerpt = (node: BlockNode) => {
  const value =
    (node.props.title || node.props.text) ??
    node.props.label ??
    node.props.alt ??
    node.props.brand;
  return typeof value === 'string' ? value.trim().slice(0, 60) : '';
};

export function Outline({
  types,
  editable,
}: {
  types: Map<string, BlockType>;
  editable: boolean;
}) {
  const doc = useEditor((state) => state.doc);
  if (!doc) return null;
  const rows: { node: BlockNode; depth: number }[] = [];
  walk(doc.tree, (node, depth) => rows.push({ node, depth }));
  if (rows.length === 0)
    return (
      <p className={styles.help}>
        Os blocos da página aparecem aqui, na ordem em que o site os mostra.
      </p>
    );
  return (
    <div className={css.outline} data-drop-surface>
      {rows.map(({ node, depth }) => (
        <OutlineItem
          key={node.id}
          node={node}
          depth={depth}
          types={types}
          editable={editable}
        />
      ))}
    </div>
  );
}

function OutlineItem({
  node,
  depth,
  types,
  editable,
}: {
  node: BlockNode;
  depth: number;
  types: Map<string, BlockType>;
  editable: boolean;
}) {
  const isSelected = useEditor((state) => state.selected === node.id);
  const select = useEditor((state) => state.select);
  const { ref, isDragSource } = useDraggable({
    id: `outline:${node.id}`,
    data: { kind: 'move', id: node.id },
    disabled: !!node.locked || !editable,
    sensors: SENSORS,
  });
  const Icon = blockIcon(types.get(node.type));
  const text = excerpt(node);
  return (
    <button
      ref={ref}
      type="button"
      className={css.outlineItem}
      data-outline-id={node.id}
      data-container={types.get(node.type)?.isContainer || undefined}
      data-selected={isSelected}
      data-hidden={!!node.hidden}
      data-dragging={isDragSource}
      aria-current={isSelected || undefined}
      style={{ paddingLeft: 8 + depth * 16 }}
      onClick={() => {
        select(node.id);
        document
          .querySelector(`[data-b="${CSS.escape(node.id)}"]`)
          ?.scrollIntoView({ block: 'nearest' });
      }}
    >
      <Icon size={14} aria-hidden />
      <span className={css.outlineLabel}>
        {types.get(node.type)?.name ?? node.type}
        {node.hidden ? ' (oculto)' : ''}
        {text && <span className={css.outlineText}> {text}</span>}
      </span>
    </button>
  );
}

/* ------------------------------------------------------------------ inspetor do bloco */

export function BlockInspector({
  types,
  sources,
  editable,
}: {
  types: Map<string, BlockType>;
  sources: DataSource[];
  editable: boolean;
}) {
  const node = useEditor(selectedNode);
  const change = useEditor((state) => state.change);
  const remove = useEditor((state) => state.remove);
  const duplicate = useEditor((state) => state.duplicate);
  const shift = useEditor((state) => state.shift);
  const doc = useEditor((state) => state.doc);
  if (!node || !doc)
    return (
      <p className={styles.help}>
        Selecione um bloco no canvas ou na estrutura para ver e mudar as propriedades
        dele.
      </p>
    );
  const at = locate(doc.tree, node.id)!;
  const blockType = types.get(node.type);
  const Icon = blockIcon(blockType);
  return (
    <div className={css.stack}>
      <div className={css.inspectorHead}>
        <h2 className={css.inspectorName}>
          <Icon size={16} aria-hidden />
          <span className={css.outlineLabel}>{blockType?.name ?? node.type}</span>
          {node.locked && <Badge tone="warn">travado</Badge>}
        </h2>
        {editable && (
          <div className={css.actions} role="group" aria-label="Ações do bloco">
            <IconButton
              icon={ArrowUp}
              label="Mover para cima"
              isDisabled={!!node.locked || at.index === 0}
              onPress={() => shift(node.id, -1)}
            />
            <IconButton
              icon={ArrowDown}
              label="Mover para baixo"
              isDisabled={!!node.locked || at.index === at.list.length - 1}
              onPress={() => shift(node.id, 1)}
            />
            <IconButton icon={Copy} label="Duplicar" onPress={() => duplicate(node.id)} />
            <IconButton
              icon={Trash2}
              label="Remover"
              shortcut="Delete"
              isDisabled={!!node.locked}
              onPress={() => remove(node.id)}
            />
          </div>
        )}
      </div>
      <section className={css.section} aria-label="Conteúdo">
        <h3 className={css.sectionTitle}>
          Conteúdo{blockType?.pluginId ? ` · plugin ${blockType.pluginId}` : ''}
        </h3>
        {blockType && (
          <SchemaForm
            key={node.id}
            schema={blockType.propsSchema}
            value={node.props}
            skip={node.type === 'SLOT' ? ['slotKey', 'allow'] : []}
            onChange={(value) =>
              change((draft) => {
                find(draft.tree, node.id)!.props = value;
              })
            }
          />
        )}
        {blockType?.supportsDataSource && (
          <PickerField
            label="De onde vêm os dados"
            value={node.dataSourceId ?? ''}
            onChange={(value) =>
              change((draft) => {
                find(draft.tree, node.id)!.dataSourceId = value || null;
              })
            }
            placeholder="Escolha a fonte"
            emptyText={
              'Nenhuma fonte. Plugins como Cursos ' +
              'criam as fontes ao serem instalados.'
            }
            options={sources.map((dataSource) => ({
              value: dataSource.id,
              label: dataSource.name,
              hint:
                dataSource.resultShape === 'SINGLE'
                  ? 'Um item, conforme o endereço da página'
                  : 'Lista de itens',
            }))}
          />
        )}
      </section>
      <LayoutControls key={`layout-${node.id}`} node={node} />
    </div>
  );
}

/*
 * ------------------------------------------------------------------ revisão: histórico e
 * comentários
 */

const ENTRY: Record<string, string> = {
  COMMENT: 'comentou',
  APPROVED: 'aprovou',
  CHANGES_REQUESTED: 'pediu alterações',
  SUBMITTED: 'enviou para revisão',
  SCHEDULED: 'agendada para',
  PUBLISHED: 'publicou',
};

export function ReviewPanel({
  kind,
  versionId,
  types,
}: {
  kind: Kind;
  versionId: string;
  types: Map<string, BlockType>;
}) {
  const queryClient = useQueryClient();
  const doc = useEditor((state) => state.doc);
  const selected = useEditor(selectedNode);
  const select = useEditor((state) => state.select);
  const [body, setBody] = useState('');
  const [onBlock, setOnBlock] = useState(true);
  const nameOf = usePersonName();
  const entries = useQuery({
    queryKey: ['review', versionId],
    queryFn: () => api<ReviewEntry[]>(`/versions/${kind}/${versionId}/comments`),
  });
  const add = useMutation({
    mutationFn: () =>
      api(`/versions/${kind}/${versionId}/comments`, {
        method: 'POST',
        body: { body, blockId: onBlock && selected ? selected.id : '' },
      }),
    onSuccess: () => {
      setBody('');
      void queryClient.invalidateQueries({ queryKey: ['review', versionId] });
    },
  });
  return (
    <div className={css.stack}>
      {(entries.data ?? []).length === 0 && (
        <span className={styles.help}>Sem comentários nesta versão.</span>
      )}
      {(entries.data ?? []).map((entry) => {
        const commentedBlock =
          entry.blockId && doc ? find(doc.tree, entry.blockId) : undefined;
        return (
          <div key={entry.id} className={css.entry}>
            <div>
              <strong>{nameOf(entry.author) || 'agendador'}</strong>{' '}
              {ENTRY[entry.kind] ?? entry.kind}
              {entry.kind === 'SCHEDULED'
                ? ` ${new Date(entry.body).toLocaleString('pt-BR')}`
                : ''}{' '}
              <span className={styles.help}>
                {new Date(entry.createdAt).toLocaleString('pt-BR')}
              </span>
            </div>
            {entry.kind !== 'SCHEDULED' && entry.body && <div>{entry.body}</div>}
            {commentedBlock && (
              <button
                className={css.outlineItem}
                onClick={() => select(commentedBlock.id)}
              >
                No bloco {types.get(commentedBlock.type)?.name ?? commentedBlock.type}
              </button>
            )}
          </div>
        );
      })}
      {can('EDITOR') && (
        <>
          <Field label="Novo comentário" multiline value={body} onChange={setBody} />
          {selected && (
            <ToggleField
              label={`Sobre o bloco ${types.get(selected.type)?.name ?? 'selecionado'}`}
              value={onBlock}
              onChange={setOnBlock}
            />
          )}
          <div>
            <Button
              onPress={() => add.mutate()}
              isDisabled={!body.trim() || add.isPending}
            >
              Comentar
            </Button>
          </div>
        </>
      )}
      <ErrorBox error={add.error ?? entries.error} />
    </div>
  );
}

/* ------------------------------------------------------------------ versões */

export function VersionsPanel({
  kind,
  itemId,
  onRestored,
}: {
  kind: Kind;
  itemId: string;
  onRestored: () => void;
}) {
  const queryClient = useQueryClient();
  const nameOf = usePersonName();
  const versions = useQuery({
    queryKey: ['versions', kind, itemId],
    queryFn: () => api<{ items: VersionSummary[] }>(`/items/${kind}/${itemId}/versions`),
  });
  const restore = useMutation({
    mutationFn: (version: VersionSummary) =>
      api(`/versions/${kind}/${version.id}/transitions`, {
        method: 'POST',
        body: { action: 'RESTORE' },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['versions', kind, itemId] });
      onRestored();
    },
  });
  return (
    <div className={css.stack}>
      {(versions.data?.items ?? []).map((version) => (
        <div key={version.id} className={css.entry}>
          <div className={styles.row}>
            <strong>v{version.versionNumber}</strong>
            <Badge tone={statusTone(version.status)}>
              {STATUS[version.status] ?? version.status}
            </Badge>
          </div>
          <div className={styles.help}>
            {nameOf(version.createdBy) || '—'} ·{' '}
            {version.createdAt ? new Date(version.createdAt).toLocaleString('pt-BR') : ''}
            {version.changeNote ? ` · ${version.changeNote}` : ''}
          </div>
          {can('EDITOR') &&
            ['PUBLISHED', 'SUPERSEDED', 'UNPUBLISHED'].includes(version.status) && (
              <Button variant="ghost" onPress={() => restore.mutate(version)}>
                Criar rascunho a partir desta
              </Button>
            )}
        </div>
      ))}
      <ErrorBox error={restore.error ?? versions.error} />
    </div>
  );
}
