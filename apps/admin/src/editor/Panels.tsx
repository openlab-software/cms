import { useDraggable } from '@dnd-kit/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  CopyPlus,
  Ellipsis,
  Eye,
  EyeOff,
  Lock,
  LockOpen,
  Search,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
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
  ActionMenu,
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
import { ChoiceField, PickerField, ToggleField } from '@/ui/fields';
import { SchemaForm } from '@/ui/SchemaForm';
import { blockIcon } from './blockIcons';
import { blockMenu } from './BlockMenu';
import { addBlock, chosen, COMMANDS, reveal, useCommandScope } from './commands';
import { SENSORS } from './DragLayer';
import * as css from './editor.css';
import { labelOf } from './labels';
import { LayoutControls } from './LayoutControls';
import { columnsOf, placementAt, setFit, setPlacement } from './responsive';
import { selectedNode, useEditor, type Kind } from './store';
import { find, locate, pathTo } from './tree';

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
/** Tipos que a pessoa pode pôr na página. */
export const insertable = (types: BlockType[]) =>
  types.filter(
    (blockType) => blockType.enabledForSite && !HIDDEN_FROM_PALETTE.has(blockType.code),
  );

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
  const scope = useCommandScope();
  const [query, setQuery] = useState('');
  const search = plain(query.trim());
  const byCategory = new Map<string, BlockType[]>();
  for (const blockType of insertable(types).filter((blockType) =>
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
  const add = (blockType: BlockType) => {
    addBlock(blockType, scope.types);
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
  const selected = useEditor((state) => state.selected);
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const list = useRef<HTMLDivElement>(null);
  // Escolher um bloco no canvas abre os contêineres dele e traz a linha à vista.
  useEffect(() => {
    const { doc: current } = useEditor.getState();
    if (!selected || !current) return;
    const above = pathTo(current.tree, selected).slice(0, -1);
    setClosed((before) =>
      above.some((node) => before.has(node.id))
        ? new Set([...before].filter((id) => !above.some((node) => node.id === id)))
        : before,
    );
    const request = requestAnimationFrame(() =>
      list.current
        ?.querySelector(`[data-outline-id="${CSS.escape(selected)}"]`)
        ?.scrollIntoView({ block: 'nearest' }),
    );
    return () => cancelAnimationFrame(request);
  }, [selected]);
  if (!doc) return null;
  const rows: { node: BlockNode; depth: number }[] = [];
  const collect = (nodes: BlockNode[], depth: number) => {
    for (const node of nodes) {
      rows.push({ node, depth });
      if (node.children && !closed.has(node.id)) collect(node.children, depth + 1);
    }
  };
  collect(doc.tree, 0);
  if (rows.length === 0)
    return (
      <p className={styles.help}>
        Os blocos da página aparecem aqui, na ordem em que o site os mostra.
      </p>
    );
  const toggle = (id: string, isOpen: boolean) =>
    setClosed((before) => {
      const next = new Set(before);
      if (isOpen) next.delete(id);
      else next.add(id);
      return next;
    });
  /** Setas: para cima e para baixo mudam de linha; para os lados, fecham e abrem. */
  const onArrow = (event: KeyboardEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    const id = target.closest<HTMLElement>('[data-outline-id]')?.dataset.outlineId;
    const index = rows.findIndex(({ node }) => node.id === id);
    if (index < 0 || target.closest('input')) return;
    const { node } = rows[index];
    const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    const opens = { ArrowRight: true, ArrowLeft: false }[event.key];
    if (by === undefined && opens === undefined) return;
    event.preventDefault();
    if (opens !== undefined) {
      if (node.children?.length) toggle(node.id, opens);
      return;
    }
    const next = rows[index + by!];
    if (!next) return;
    useEditor.getState().select(next.node.id);
    event.currentTarget
      .querySelector<HTMLElement>(
        `[data-outline-id="${CSS.escape(next.node.id)}"] [data-outline-main]`,
      )
      ?.focus();
    reveal(next.node.id);
  };
  return (
    <div ref={list} className={css.outline} data-drop-surface onKeyDown={onArrow}>
      {rows.map(({ node, depth }) => (
        <OutlineItem
          key={node.id}
          node={node}
          depth={depth}
          isOpen={!closed.has(node.id)}
          onToggle={(isOpen) => toggle(node.id, isOpen)}
          order={rows.map((row) => row.node.id)}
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
  isOpen,
  onToggle,
  order,
  types,
  editable,
}: {
  node: BlockNode;
  depth: number;
  isOpen: boolean;
  onToggle: (isOpen: boolean) => void;
  /** Linhas à vista, para escolher um intervalo com Shift. */
  order: string[];
  types: Map<string, BlockType>;
  editable: boolean;
}) {
  const isSelected = useEditor((state) => state.selection.includes(node.id));
  const isRenaming = useEditor((state) => state.renaming === node.id);
  const { select, toggleSelected, selectMany, rename, change } = useEditor.getState();
  const { ref, isDragSource } = useDraggable({
    id: `outline:${node.id}`,
    data: { kind: 'move', id: node.id },
    disabled: !!node.locked || !editable || isRenaming,
    sensors: SENSORS,
  });
  const Icon = blockIcon(types.get(node.type));
  const text = excerpt(node);
  const label = labelOf(node, types);
  const flip = (key: 'hidden' | 'locked') =>
    change((draft) => {
      const target = find(draft.tree, node.id)!;
      target[key] = !target[key];
    });
  const selectRange = () => {
    const { selected } = useEditor.getState();
    const from = selected ? order.indexOf(selected) : -1;
    const to = order.indexOf(node.id);
    if (from < 0) return select(node.id);
    const range = order.slice(Math.min(from, to), Math.max(from, to) + 1);
    // o principal continua a ser o de onde o intervalo saiu
    selectMany([...range.filter((id) => id !== selected), selected!]);
  };
  return (
    <div
      ref={ref}
      className={css.outlineRow}
      data-outline-id={node.id}
      data-container={types.get(node.type)?.isContainer || undefined}
      data-selected={isSelected}
      data-dragging={isDragSource}
      style={{ paddingLeft: depth * 16 }}
    >
      <button
        type="button"
        className={css.outlineToggle}
        aria-label={isOpen ? `Recolher ${label}` : `Abrir ${label}`}
        aria-expanded={isOpen}
        disabled={!node.children?.length}
        onClick={() => onToggle(!isOpen)}
      >
        <ChevronRight size={14} aria-hidden />
      </button>
      {isRenaming ? (
        <NameInput
          value={node.name ?? ''}
          placeholder={types.get(node.type)?.name ?? node.type}
          onDone={(name) => {
            rename(null);
            if (name === null || name === (node.name ?? '')) return;
            change((draft) => {
              find(draft.tree, node.id)!.name = name || null;
            });
          }}
        />
      ) : (
        <button
          type="button"
          className={css.outlineItem}
          data-outline-main
          data-hidden={!!node.hidden}
          aria-current={isSelected || undefined}
          onClick={(event) => {
            if (event.shiftKey) selectRange();
            else if (event.ctrlKey || event.metaKey) toggleSelected(node.id);
            else {
              select(node.id);
              reveal(node.id);
            }
          }}
          onDoubleClick={() => {
            if (editable) rename(node.id);
          }}
        >
          <Icon size={14} aria-hidden />
          <span className={css.outlineLabel}>
            {label}
            {text && <span className={css.outlineText}> {text}</span>}
          </span>
        </button>
      )}
      {editable && !isRenaming && (
        <>
          <button
            type="button"
            className={css.outlineFlag}
            aria-label={`Travar ${label}`}
            aria-pressed={!!node.locked}
            title={node.locked ? 'Destravar' : 'Travar: não dá para mover nem remover'}
            onClick={() => flip('locked')}
          >
            {node.locked ? (
              <Lock size={14} aria-hidden />
            ) : (
              <LockOpen size={14} aria-hidden />
            )}
          </button>
          <button
            type="button"
            className={css.outlineFlag}
            aria-label={`Esconder ${label} do site`}
            aria-pressed={!!node.hidden}
            title={node.hidden ? 'Mostrar no site' : 'Esconder do site'}
            onClick={() => flip('hidden')}
          >
            {node.hidden ? (
              <EyeOff size={14} aria-hidden />
            ) : (
              <Eye size={14} aria-hidden />
            )}
          </button>
        </>
      )}
    </div>
  );
}

/** Nome do bloco, só para quem edita. Vazio volta ao nome do tipo. */
function NameInput({
  value,
  placeholder,
  onDone,
}: {
  value: string;
  placeholder: string;
  onDone: (name: string | null) => void;
}) {
  const [name, setName] = useState(value);
  const isCanceled = useRef(false);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    field.current?.focus();
    field.current?.select();
  }, []);
  return (
    <input
      ref={field}
      className={css.outlineName}
      aria-label="Nome do bloco"
      placeholder={placeholder}
      maxLength={80}
      value={name}
      onChange={(event) => setName(event.target.value)}
      onBlur={() => onDone(isCanceled.current ? null : name.trim())}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Escape') isCanceled.current = true;
        if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur();
      }}
    />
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
  const count = useEditor((state) => state.selection.length);
  const scope = useCommandScope();
  const change = useEditor((state) => state.change);
  const remove = useEditor((state) => state.remove);
  const duplicate = useEditor((state) => state.duplicate);
  const shift = useEditor((state) => state.shift);
  const doc = useEditor((state) => state.doc);
  if (!node || !doc)
    return (
      <p className={styles.help}>
        Selecione um bloco no canvas ou na estrutura para ver e mudar as propriedades
        dele. Com Shift, selecione vários.
      </p>
    );
  if (count > 1) return <ManyInspector editable={editable} />;
  const at = locate(doc.tree, node.id)!;
  const blockType = types.get(node.type);
  const Icon = blockIcon(blockType);
  return (
    <div className={css.stack}>
      <div className={css.inspectorHead}>
        <h2 className={css.inspectorName}>
          <Icon size={16} aria-hidden />
          <span className={css.outlineLabel}>{labelOf(node, types)}</span>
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
            <IconButton
              icon={CopyPlus}
              label="Duplicar"
              onPress={() => duplicate([node.id])}
            />
            <IconButton
              icon={Trash2}
              label="Remover"
              shortcut="Delete"
              isDisabled={!!node.locked}
              onPress={() => remove([node.id])}
            />
            <ActionMenu
              label="Mais ações do bloco"
              trigger={<Ellipsis aria-hidden />}
              items={blockMenu(scope)}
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
              }, `props:${node.id}`)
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

const MANY = [
  'side-by-side',
  'stack',
  'group',
  'duplicate',
  'copy',
  'hide',
  'show',
  'lock',
  'unlock',
  'remove',
];

/** Vários blocos: o que dá para fazer com todos de uma vez. */
function ManyInspector({ editable }: { editable: boolean }) {
  const scope = useCommandScope();
  const breakpoint = useEditor((state) => state.breakpoint);
  const change = useEditor((state) => state.change);
  const nodes = chosen();
  const columns = columnsOf(breakpoint);
  const spans = new Set(nodes.map((node) => placementAt(node.layout, breakpoint).span));
  const actions = MANY.map((id) => COMMANDS.find((command) => command.id === id)!).filter(
    (command) => command.isAvailable(scope),
  );
  return (
    <div className={css.stack}>
      <h2 className={css.inspectorName}>{nodes.length} blocos</h2>
      {editable && (
        <ChoiceField
          label="Largura de cada um"
          columns={4}
          value={spans.size === 1 ? String([...spans][0]) : ''}
          options={[
            [1 / 4, '1/4'],
            [1 / 3, '1/3'],
            [1 / 2, '1/2'],
            [1, 'Toda'],
          ]
            .filter(([fraction]) => Number.isInteger(columns * Number(fraction)))
            .map(([fraction, label]) => ({
              value: String(columns * Number(fraction)),
              label: String(label),
            }))}
          onChange={(value) =>
            change((draft) => {
              for (const { id } of nodes) {
                const layouts = (find(draft.tree, id)!.layout ??= {});
                setFit(layouts, breakpoint, null);
                setPlacement(layouts, breakpoint, { span: Number(value), start: null });
              }
            })
          }
          description={spans.size > 1 ? 'Hoje as larguras são diferentes.' : undefined}
        />
      )}
      <section className={css.section} aria-label="Ações">
        <h3 className={css.sectionTitle}>Com os {nodes.length}</h3>
        <div className={css.manyActions}>
          {actions.map((command) => (
            <Button
              key={command.id}
              variant={command.danger ? 'danger' : 'secondary'}
              onPress={() => command.run(scope)}
            >
              <command.icon size={16} aria-hidden />
              {command.label}
            </Button>
          ))}
        </div>
      </section>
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
