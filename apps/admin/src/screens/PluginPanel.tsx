import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { Pin } from 'lucide-react';
import { useState, type ComponentType } from 'react';
import type { Row, RowsProps } from '@cms/plugin-sdk/admin';
import { api, type Collection } from '@/lib/api';
import { siteUrl } from '@/lib/content';
import {
  isEditable,
  useCollections,
  usePanels,
  usePins,
  usePluginAdmin,
  type Panel,
  type PluginAction,
} from '@/lib/plugins';
import { can } from '@/lib/session';
import {
  ask,
  Button,
  ErrorBox,
  FormDialog,
  PageHead,
  styles,
  Table,
  TableBody,
  TableHeader,
  Td,
  Th,
  Tr,
} from '@/ui/components';
import { brandStyle, PluginLogo } from '@/ui/PluginLogo';
import { SchemaForm } from '@/ui/SchemaForm';
import { CollectionWork } from './Items';
import * as css from './plugins.css';
import { PluginAbout } from './PluginAbout';

interface Output {
  message?: string;
  columns?: string[];
  items?: Row[];
}
interface Call {
  action: PluginAction;
  input: Row;
}
const ABOUT = 'sobre';
const ACTIONS = 'acoes';

const runAction = (panel: Panel, action: string, input: Row) =>
  api<{ output: Output }>(`/plugins/installations/${panel.id}/actions/${action}`, {
    method: 'POST',
    body: { input },
  }).then(({ output }) => output);

/** Tudo de um plugin num lugar só: pedidos, cadastros, páginas e configurações. */
export function PluginPanel() {
  const { installationId } = useParams({ strict: false });
  const panels = usePanels();
  const panel = panels.data?.find(({ id }) => id === installationId);
  if (panel) return <PanelContent key={panel.id} panel={panel} />;
  return (
    <>
      <PageHead title="Plugin" />
      <ErrorBox error={panels.error} />
      <p>
        {panels.isLoading ? (
          'Abrindo…'
        ) : (
          <>
            Este plugin não está ativo no site. <Link to="/plugins">Ver os plugins</Link>
          </>
        )}
      </p>
    </>
  );
}

function PanelContent({ panel }: { panel: Panel }) {
  const { section } = useParams({ strict: false });
  const { item } = useSearch({ strict: false });
  const navigate = useNavigate();
  const admin = usePluginAdmin(panel.pluginId);
  const all = useCollections();
  const collections = (all.data ?? []).filter(
    ({ pluginId }) => pluginId === panel.pluginId,
  );
  const views = panel.actions.filter(({ view }) => view);
  const general = panel.actions.filter((action) => !action.view && !action.rowOf);
  const hasOnlyActions = views.length === 0 && general.length > 0;
  const tabs = [
    ...(hasOnlyActions ? [{ id: ACTIONS, label: 'Ações' }] : []),
    ...views.map(({ key, label }) => ({ id: key, label })),
    ...collections.map(({ code, name }) => ({ id: code, label: name })),
    { id: ABOUT, label: can('ADMIN') ? 'Páginas e configurações' : 'Páginas' },
  ];
  const isReady = !all.isLoading && !admin.isLoading;
  const current = tabs.find(({ id }) => id === section) ?? tabs[0];
  const view = views.find(({ key }) => key === current.id);
  const collection = collections.find(({ code }) => code === current.id);
  return (
    <div className={css.panel} style={brandStyle(panel.brand)}>
      <Banner panel={panel} />
      <nav className={css.sections} aria-label={`Partes de ${panel.name}`}>
        {tabs.map(({ id, label }) => (
          <Link
            key={id}
            to="/plugins/$installationId/$section"
            params={{ installationId: panel.id, section: id }}
            className={css.sectionLink}
            aria-current={id === current.id ? 'page' : undefined}
            data-status={id === current.id ? 'active' : undefined}
            activeProps={{}}
          >
            {label}
          </Link>
        ))}
      </nav>
      <ErrorBox error={all.error ?? admin.error} />
      {isReady && (view || current.id === ACTIONS) && (
        <PanelView
          key={current.id}
          panel={panel}
          view={view}
          Rows={view && admin.data?.views?.[view.key]}
          general={view === views[0] ? general : []}
        />
      )}
      {isReady && collection && isEditable(collection) && (
        <CollectionWork
          key={collection.id}
          collection={collection}
          admin={admin.data?.collections?.[collection.code]}
          itemId={item}
          onItem={(id) =>
            void navigate({
              to: '/plugins/$installationId/$section',
              params: { installationId: panel.id, section: collection.code },
              search: id ? { item: id } : {},
            })
          }
        />
      )}
      {isReady && collection && !isEditable(collection) && (
        <ExternalItems collection={collection} />
      )}
      {isReady && current.id === ABOUT && <PluginAbout panel={panel} />}
    </div>
  );
}

function Banner({ panel }: { panel: Panel }) {
  const { pins, toggle } = usePins();
  const isPinned = pins.includes(panel.id);
  return (
    <header className={css.banner}>
      <PluginLogo brand={panel.brand} name={panel.name} size={72} />
      <div>
        <h1>{panel.name}</h1>
        <p>{panel.summary}</p>
      </div>
      <div className={css.bannerTools}>
        {panel.pages[0] && (
          <a href={siteUrl() + panel.pages[0].path} target="_blank" rel="noreferrer">
            Ver no site
          </a>
        )}
        <button
          type="button"
          className={css.pin}
          aria-pressed={isPinned}
          aria-label={isPinned ? 'Tirar do menu' : 'Fixar no menu'}
          title={isPinned ? 'Tirar do menu' : 'Fixar no menu'}
          onClick={() => toggle(panel.id)}
        >
          <Pin size={18} aria-hidden />
        </button>
      </div>
    </header>
  );
}

/** Coleção de uma API externa: aqui só se confere o que está chegando. */
function ExternalItems({ collection }: { collection: Collection }) {
  const items = useQuery({
    queryKey: ['items', collection.id],
    queryFn: () =>
      api<{ items: Row[]; total: number }>(
        `/collections/${collection.id}/items?limit=50`,
      ),
  });
  return (
    <>
      <p className={styles.muted}>
        Estes dados vêm de outro sistema. Para mudar um deles, edite na origem.
      </p>
      <ErrorBox error={items.error} />
      {items.isLoading && <p className={styles.muted}>Buscando na origem…</p>}
      {items.data?.items.length === 0 && <p>A origem não devolveu nenhum item.</p>}
      {(items.data?.items.length ?? 0) > 0 && (
        <Table>
          <TableHeader>
            <Tr>
              <Th>Título</Th>
              <Th>Resumo</Th>
            </Tr>
          </TableHeader>
          <TableBody>
            {items.data!.items.map((row, index) => (
              <Tr key={String(row.id ?? index)}>
                <Td>{String(row.title ?? row.name ?? row.id)}</Td>
                <Td>{String(row.summary ?? '').slice(0, 160)}</Td>
              </Tr>
            ))}
          </TableBody>
        </Table>
      )}
    </>
  );
}

function PanelView({
  panel,
  view,
  Rows = PlainRows,
  general,
}: {
  panel: Panel;
  /** Ausente no plugin que só tem ações. */
  view?: PluginAction;
  Rows?: ComponentType<RowsProps>;
  general: PluginAction[];
}) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<Call | null>(null);
  const result = useQuery({
    queryKey: ['panel', panel.id, view?.key],
    enabled: !!view,
    queryFn: () => runAction(panel, view!.key, {}),
  });
  const run = useMutation({
    mutationFn: ({ action, input }: Call) => runAction(panel, action.key, input),
    onSuccess: () => {
      setForm(null);
      void queryClient.invalidateQueries({ queryKey: ['panel', panel.id] });
    },
  });
  const start = (call: Call) =>
    call.action.confirm
      ? ask(call.action.confirm, () => run.mutate(call), {
          action: call.action.label,
          danger: false,
        })
      : run.mutate(call);
  const open = (action: PluginAction, input: Row = {}) =>
    action.inputSchema ? setForm({ action, input }) : start({ action, input });
  const rowActions = panel.actions.filter(({ rowOf }) => rowOf && rowOf === view?.key);
  const rows = result.data?.items ?? [];
  return (
    <>
      {general.length > 0 && (
        <div className={styles.row}>
          {general.map((action) => (
            <Button key={action.key} onPress={() => open(action)}>
              {action.label}
            </Button>
          ))}
        </div>
      )}
      {view?.description && <p className={styles.muted}>{view.description}</p>}
      {!form && <ErrorBox error={run.error} />}
      {run.data?.message && (
        <p role="status" className={styles.alert.ok}>
          {run.data.message}
        </p>
      )}
      {run.data && !run.data.message && <RawOutput output={run.data} />}
      <ErrorBox error={result.error} />
      {result.isLoading && <p className={styles.muted}>Carregando…</p>}
      {view && result.data && rows.length === 0 && (
        <div className={css.empty}>
          <p>Nada em “{view.label}” ainda. O que chegar pelo site aparece aqui.</p>
        </div>
      )}
      {rows.length > 0 && (
        <Rows
          rows={rows}
          actions={(row, keys) => (
            <div className="plug-actions">
              {rowActions
                .filter(({ key }) => !keys || keys.includes(key))
                .map((action) => (
                  <Button
                    key={action.key}
                    isDisabled={run.isPending}
                    onPress={() => open(action, { id: row.id })}
                  >
                    {action.label}
                  </Button>
                ))}
            </div>
          )}
        />
      )}
      {form && (
        <FormDialog title={form.action.label} onClose={() => setForm(null)}>
          <form
            className={styles.grid}
            onSubmit={(event) => {
              event.preventDefault();
              start(form);
            }}
          >
            {form.action.description && (
              <span className={styles.help}>{form.action.description}</span>
            )}
            <SchemaForm
              schema={form.action.inputSchema!}
              skip={['id']}
              value={form.input}
              onChange={(input) => setForm({ ...form, input })}
            />
            <ErrorBox error={run.error} />
            <div>
              <Button type="submit" variant="primary" isDisabled={run.isPending}>
                {form.action.label}
              </Button>
            </div>
          </form>
        </FormDialog>
      )}
    </>
  );
}

const cell = (value: unknown) => {
  if (value == null || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Sim' : 'Não';
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
};

/** Resposta sem mensagem: cada lista dela vira uma tabela. */
function RawOutput({ output }: { output: Output }) {
  const lists = Object.values(output).filter(
    (value): value is Row[] =>
      Array.isArray(value) && value.length > 0 && typeof value[0] === 'object',
  );
  if (lists.length === 0) return <p role="status">Pronto, mas não há nada a mostrar.</p>;
  return lists.map((rows, index) => <PlainRows key={index} rows={rows} />);
}

/** Tabela padrão, para plugins do registro remoto, que não trazem componentes. */
function PlainRows({ rows, actions }: Pick<RowsProps, 'rows'> & Partial<RowsProps>) {
  const columns = Object.keys(rows[0]).filter((key) => key !== 'id');
  return (
    <Table>
      <TableHeader>
        <Tr>
          {columns.map((column) => (
            <Th key={column}>{column}</Th>
          ))}
          {actions && <Th />}
        </Tr>
      </TableHeader>
      <TableBody>
        {rows.map((row, index) => (
          <Tr key={String(row.id ?? index)}>
            {columns.map((column) => (
              <Td key={column}>{cell(row[column])}</Td>
            ))}
            {actions && <Td>{actions(row)}</Td>}
          </Tr>
        ))}
      </TableBody>
    </Table>
  );
}
