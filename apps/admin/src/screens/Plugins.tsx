import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { api, type Installation, type JsonSchema, type PluginPackage } from '@/lib/api';
import {
  ask,
  Badge,
  Button,
  Check,
  ErrorBox,
  Field,
  PageHead,
  styles,
  statusTone,
  Table,
  TableBody,
  Td,
  Tr,
} from '@/ui/components';
import { MoreOptions } from '@/ui/fields';
import { SchemaForm } from '@/ui/SchemaForm';

const PERMISSION_LABEL: Record<string, string> = {
  'integration.connections:write': 'Criar conexões com sistemas externos',
  'integration.mappings:write': 'Definir como os dados externos são lidos',
  'catalog.collections:write': 'Criar coleções de conteúdo',
  'catalog.dataSources:write': 'Criar fontes de dados para os blocos',
  'content.blockTypes:write': 'Adicionar novos tipos de bloco ao editor',
  'content.templates:write': 'Criar templates de página',
  'content.pages:write': 'Criar e publicar páginas',
  'events:subscribe': 'Receber eventos do site (ex.: página publicada)',
  'admin.actions:write': 'Oferecer ações no painel',
  'backend:render': 'Gerar o HTML dos próprios blocos (sanitizado pelo CMS)',
};
const describe = (permission: string, settings: Record<string, unknown>) => {
  const resolved = permission.replace(
    /\{\{\s*settings\.(\w+)\s*\}\}/g,
    (_, key: string) => String(settings[key] ?? `<${key}>`),
  );
  return resolved.startsWith('network:')
    ? `Acessar a rede: ${resolved.slice(8)}`
    : (PERMISSION_LABEL[permission] ?? permission);
};

export function Store() {
  const store = useQuery({
    queryKey: ['store'],
    queryFn: () => api<PluginPackage[]>('/plugins/store'),
  });
  const installations = useQuery({
    queryKey: ['installations'],
    queryFn: () => api<Installation[]>('/plugins/installations'),
  });
  const installed = new Map(
    (installations.data ?? []).map((installation) => [
      installation.pluginId,
      installation,
    ]),
  );
  const queryClient = useQueryClient();
  const sync = useMutation({
    mutationFn: () =>
      api<{ added: number; updated: number; errors: string[]; registryUrl: string }>(
        '/plugins/registry/sync',
        { method: 'POST' },
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['store'] }),
  });
  return (
    <>
      <PageHead title="Loja de plugins">
        <Button onPress={() => sync.mutate()} isDisabled={sync.isPending}>
          {sync.isPending ? 'Atualizando…' : 'Atualizar do registro'}
        </Button>
      </PageHead>
      <p className={styles.muted}>
        Plugins do build (com componentes no site) e do registro remoto (verificados por
        sha256; blocos gerados pelo backend do plugin).
      </p>
      {sync.data && (
        <div className={sync.data.errors.length ? styles.alert.error : styles.alert.ok}>
          Registro {sync.data.registryUrl || '(não configurado)'}: {sync.data.added}{' '}
          novo(s), {sync.data.updated} atualizado(s).
          {sync.data.errors.length > 0 && (
            <ul>
              {sync.data.errors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <ErrorBox error={store.error ?? sync.error} />
      <div className={styles.grid}>
        {(store.data ?? []).map((pluginPackage) => {
          const item = installed.get(pluginPackage.id);
          return (
            <div key={pluginPackage.id} className={styles.card}>
              <div className={styles.row}>
                <strong>{pluginPackage.name}</strong>
                <Badge>{pluginPackage.category}</Badge>
                <Badge>
                  {pluginPackage.source === 'REGISTRY' ? 'registro' : 'build'}
                </Badge>
                {item && <Badge tone={statusTone(item.status)}>{item.status}</Badge>}
              </div>
              <span className={styles.muted}>{pluginPackage.summary}</span>
              <span className={styles.help}>
                {pluginPackage.publisher} · v{pluginPackage.version}
              </span>
              <div>
                <Link
                  className={styles.button.secondary}
                  to="/loja/$pluginId"
                  params={{ pluginId: pluginPackage.id }}
                >
                  {item ? 'Detalhes' : 'Ver e instalar'}
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

export function StorePlugin() {
  const { pluginId } = useParams({ from: '/loja/$pluginId' });
  const queryClient = useQueryClient();
  const pluginPackage = useQuery({
    queryKey: ['store', pluginId],
    queryFn: () => api<PluginPackage>(`/plugins/store/${pluginId}`),
  });
  const installations = useQuery({
    queryKey: ['installations'],
    queryFn: () => api<Installation[]>('/plugins/installations'),
  });
  const current = installations.data?.find(
    (installation) =>
      installation.pluginId === pluginId && installation.status !== 'FAILED',
  );
  const manifest = pluginPackage.data?.manifest;
  const [settings, setSettings] = useState<Record<string, unknown>>({});
  const [secrets, setSecrets] = useState<Record<string, string>>({});
  const [accepted, setAccepted] = useState(false);
  const [backendUrl, setBackendUrl] = useState<string | null>(null);
  const install = useMutation({
    mutationFn: () =>
      api<Installation>('/plugins/installations', {
        method: 'POST',
        body: {
          pluginId,
          settings,
          secrets,
          acceptedPermissions: accepted ? (manifest?.permissions ?? []) : [],
          backendUrl: backendUrl ?? manifest?.backend?.defaultUrl ?? '',
        },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['installations'] });
      void queryClient.invalidateQueries({ queryKey: ['pages'] });
    },
  });
  const contributes = useMemo(
    () =>
      Object.entries(manifest?.contributes ?? {}).filter(
        ([, value]) => Array.isArray(value) && value.length,
      ),
    [manifest],
  );
  if (!manifest) return <ErrorBox error={pluginPackage.error} />;
  const LABEL: Record<string, string> = {
    connections: 'Conexões',
    collections: 'Coleções',
    dataSources: 'Fontes de dados',
    blockTypes: 'Blocos',
    pageTemplates: 'Páginas/templates',
    adminPages: 'Telas do admin',
    eventSubscriptions: 'Eventos',
    actions: 'Ações no painel',
  };
  return (
    <>
      <PageHead title={manifest.name}>
        <Badge>{manifest.category}</Badge>
        <Badge>v{manifest.version}</Badge>
      </PageHead>
      <p>{manifest.description ?? manifest.summary}</p>
      <div className={styles.card}>
        <h2>O que o plugin adiciona</h2>
        <ul>
          {contributes.map(([key, value]) => (
            <li key={key}>
              <strong>{LABEL[key] ?? key}:</strong>{' '}
              {(value as { name?: string; label?: string; key: string }[])
                .map((item) => item.name ?? item.label ?? item.key)
                .join(', ')}
            </li>
          ))}
        </ul>
      </div>
      {install.data && (
        <div
          className={
            install.data.status === 'ACTIVE' ? styles.alert.ok : styles.alert.error
          }
        >
          {install.data.status === 'ACTIVE'
            ? 'Instalado e ativo. As páginas do plugin já estão publicadas.'
            : `Instalação falhou e foi desfeita: ${install.data.lastError}`}{' '}
          <Link to="/plugins">Ver plugins instalados</Link>
        </div>
      )}
      {current ? (
        <div className={styles.alert.info}>
          Plugin já instalado ({current.status}). Gerencie em{' '}
          <Link to="/plugins">Plugins instalados</Link>.
        </div>
      ) : (
        <form
          className={styles.card}
          onSubmit={(event) => {
            event.preventDefault();
            install.mutate();
          }}
        >
          <h2>Configuração</h2>
          <SchemaForm
            schema={(manifest.settings?.schema ?? {}) as JsonSchema}
            value={settings}
            onChange={setSettings}
          />
          {(manifest.settings?.secrets ?? []).map(
            (section: { key: string; title: string; required?: boolean }) => (
              <Field
                key={section.key}
                label={section.title}
                type="password"
                isRequired={section.required}
                value={secrets[section.key] ?? ''}
                description="Guardado cifrado na conexão; nunca é exibido de novo."
                onChange={(value) => setSecrets({ ...secrets, [section.key]: value })}
              />
            ),
          )}
          {manifest.backend && (
            <MoreOptions
              label="Endereço do serviço do plugin"
              isOpen={!manifest.backend.defaultUrl}
            >
              <Field
                label="Endereço (host:porta)"
                value={backendUrl ?? manifest.backend.defaultUrl ?? ''}
                onChange={setBackendUrl}
                isRequired
                description={
                  'Serviço do próprio plugin (gRPC, ' +
                  'cms.plugin.v1.PluginRuntimeService). O core ' +
                  'confere a identidade antes de instalar.'
                }
              />
            </MoreOptions>
          )}
          <h2>Permissões solicitadas</h2>
          <ul>
            {(manifest.permissions ?? []).map((permission: string) => (
              <li key={permission}>
                {describe(permission, {
                  ...defaultsOf(manifest.settings?.schema),
                  ...settings,
                })}
              </li>
            ))}
          </ul>
          <Check isSelected={accepted} onChange={setAccepted}>
            Aceito conceder essas permissões ao plugin
          </Check>
          <div>
            <Button
              type="submit"
              variant="primary"
              isDisabled={!accepted || install.isPending}
            >
              {install.isPending ? 'Instalando…' : 'Instalar'}
            </Button>
          </div>
          <ErrorBox error={install.error} />
        </form>
      )}
    </>
  );
}

const defaultsOf = (schema?: JsonSchema) =>
  Object.fromEntries(
    Object.entries(schema?.properties ?? {})
      .filter(([, property]) => property.default !== undefined)
      .map(([key, property]) => [key, property.default]),
  );

const STATUS_LABEL: Record<string, string> = {
  ACTIVE: 'Ativo',
  INSTALLING: 'Instalando',
  UNINSTALLING: 'Desinstalando',
  FAILED: 'Falhou',
};
const statusLabel = (status: string) => STATUS_LABEL[status] ?? status;

const readable = (value: unknown): string => {
  if (value == null || value === '') return 'Não definido';
  if (typeof value === 'boolean') return value ? 'Sim' : 'Não';
  if (Array.isArray(value)) return value.map(readable).join(', ');
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
};
/** Configurações com o nome que o plugin deu a cada campo, na ordem do formulário. */
const settingsOf = (installation: Installation, schema?: JsonSchema) => {
  const orderOf = (key: string) => schema?.properties?.[key]?.['x-ui']?.order ?? 99;
  return Object.entries(installation.settings ?? {})
    .sort(([left], [right]) => orderOf(left) - orderOf(right))
    .map(([key, value]) => ({
      label: schema?.properties?.[key]?.title ?? key,
      value: readable(value),
    }));
};
const installationFacts = (installation: Installation, publisher?: string) => [
  { label: 'Versão', value: installation.version },
  ...(publisher ? [{ label: 'Publicado por', value: publisher }] : []),
  {
    label: 'Instalado em',
    value: new Date(installation.installedAt).toLocaleDateString('pt-BR'),
  },
  ...(installation.backendUrl
    ? [{ label: 'Endereço do serviço', value: installation.backendUrl }]
    : []),
];
const Facts = ({ items }: { items: { label: string; value: string }[] }) => (
  <dl className={styles.facts}>
    {items.map((item) => (
      <div key={item.label}>
        <dt>{item.label}</dt>
        <dd>{item.value}</dd>
      </div>
    ))}
  </dl>
);
const PluginStatus = ({ installation }: { installation: Installation }) => (
  <div className={styles.row}>
    <Badge tone={statusTone(installation.status)}>
      {statusLabel(installation.status)}
    </Badge>
    {installation.backendUrl && (
      <Badge tone={installation.backendStatus === 'UP' ? 'info' : 'danger'}>
        {installation.backendStatus === 'UP' ? 'Serviço no ar' : 'Serviço fora do ar'}
      </Badge>
    )}
  </div>
);

function InstalledPlugin({
  installation,
  pluginPackage,
}: {
  installation: Installation;
  pluginPackage?: PluginPackage;
}) {
  const queryClient = useQueryClient();
  const name = pluginPackage?.name ?? installation.pluginId;
  const settings = settingsOf(installation, pluginPackage?.manifest?.settings?.schema);
  const [isLogOpen, setIsLogOpen] = useState(false);
  const log = useQuery({
    queryKey: ['install-log', installation.id],
    enabled: isLogOpen,
    queryFn: () =>
      api<
        { operation: string; contributionKey: string; status: string; detail: string }[]
      >(`/plugins/installations/${installation.id}/log`),
  });
  const uninstall = useMutation({
    mutationFn: () =>
      api(`/plugins/installations/${installation.id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['installations'] });
      void queryClient.invalidateQueries({ queryKey: ['pages'] });
    },
  });
  return (
    <div className={`${styles.card} ${styles.sheet}`}>
      <div className={styles.sheetHead}>
        <div className={styles.sheetTitle}>
          <h2>{name}</h2>
          <p>{pluginPackage?.summary ?? installation.pluginId}</p>
        </div>
        <PluginStatus installation={installation} />
      </div>
      {installation.lastError && (
        <div className={styles.alert.error}>{installation.lastError}</div>
      )}
      <PluginActions installation={installation} />
      <div className={styles.sheetGroups}>
        {settings.length > 0 && (
          <section>
            <h3>Configuração</h3>
            <Facts items={settings} />
          </section>
        )}
        <section>
          <h3>Instalação</h3>
          <Facts items={installationFacts(installation, pluginPackage?.publisher)} />
        </section>
      </div>
      <div className={styles.sheetFoot}>
        <Button variant="ghost" onPress={() => setIsLogOpen(!isLogOpen)}>
          {isLogOpen ? 'Ocultar registro' : 'Ver registro da instalação'}
        </Button>
        <span className={styles.quietDanger}>
          <Button
            variant="ghost"
            isDisabled={uninstall.isPending}
            onPress={() =>
              ask(`Desinstalar ${name}?`, () => uninstall.mutate(), {
                action: 'Desinstalar',
                detail:
                  'As páginas, blocos, fontes e a conexão criados pelo plugin ' +
                  'serão removidos.',
              })
            }
          >
            Desinstalar
          </Button>
        </span>
      </div>
      <ErrorBox error={uninstall.error ?? log.error} />
      {isLogOpen && (
        <Table>
          <TableBody>
            {(log.data ?? []).map((step, index) => (
              <Tr key={index}>
                <Td>{step.operation}</Td>
                <Td>{step.contributionKey}</Td>
                <Td>
                  <Badge
                    tone={statusTone(step.status === 'DONE' ? 'ACTIVE' : step.status)}
                  >
                    {step.status}
                  </Badge>
                </Td>
                <Td>{step.detail}</Td>
              </Tr>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}

export function Installed() {
  const installations = useQuery({
    queryKey: ['installations'],
    queryFn: () => api<Installation[]>('/plugins/installations'),
  });
  const store = useQuery({
    queryKey: ['store'],
    queryFn: () => api<PluginPackage[]>('/plugins/store'),
  });
  return (
    <>
      <PageHead title="Plugins instalados">
        <Link className={styles.button.secondary} to="/loja">
          Loja
        </Link>
      </PageHead>
      <ErrorBox error={installations.error} />
      {installations.data?.length === 0 && (
        <span className={styles.muted}>Nenhum plugin instalado.</span>
      )}
      {(installations.data ?? []).map((installation) => (
        <InstalledPlugin
          key={installation.id}
          installation={installation}
          pluginPackage={store.data?.find((item) => item.id === installation.pluginId)}
        />
      ))}
    </>
  );
}

interface ActionDefinition {
  key: string;
  label: string;
  description?: string;
  inputSchema?: JsonSchema;
  confirm?: string;
}

/**
 * Ações declaradas no manifesto (contributes.actions), executadas pelo backend do plugin.
 */
function PluginActions({ installation }: { installation: Installation }) {
  const pluginPackage = useQuery({
    queryKey: ['store', installation.pluginId],
    queryFn: () => api<PluginPackage>(`/plugins/store/${installation.pluginId}`),
  });
  const actions: ActionDefinition[] =
    pluginPackage.data?.manifest?.contributes?.actions ?? [];
  const [open, setOpen] = useState<string | null>(null);
  const [input, setInput] = useState<Record<string, unknown>>({});
  const run = useMutation({
    mutationFn: (actionDefinition: ActionDefinition) =>
      api<{ output: unknown }>(
        `/plugins/installations/${installation.id}/actions/${actionDefinition.key}`,
        { method: 'POST', body: { input } },
      ),
    onSuccess: () => {
      setInput({});
      setOpen(null);
    },
  });
  const start = (actionDefinition: ActionDefinition) =>
    actionDefinition.confirm
      ? ask(actionDefinition.confirm, () => run.mutate(actionDefinition), {
          action: 'Executar',
          danger: false,
        })
      : run.mutate(actionDefinition);
  if (!actions.length) return null;
  const current = actions.find((action) => action.key === open);
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <div className={styles.row}>
        {actions.map((action) => (
          <Button
            key={action.key}
            onPress={() => {
              if (action.inputSchema) {
                setOpen(action.key);
                setInput({});
                return;
              }
              start(action);
            }}
          >
            {action.label}
          </Button>
        ))}
      </div>
      {current?.inputSchema && (
        <form
          className={styles.card}
          onSubmit={(event) => {
            event.preventDefault();
            start(current);
          }}
        >
          <strong>{current.label}</strong>
          {current.description && (
            <span className={styles.help}>{current.description}</span>
          )}
          <SchemaForm schema={current.inputSchema} value={input} onChange={setInput} />
          <div className={styles.row}>
            <Button type="submit" variant="primary" isDisabled={run.isPending}>
              Executar
            </Button>
            <Button variant="ghost" onPress={() => setOpen(null)}>
              Cancelar
            </Button>
          </div>
        </form>
      )}
      <ErrorBox error={run.error} />
      {run.data !== undefined && (
        <pre className={styles.mono} style={{ maxHeight: 260, overflow: 'auto' }}>
          {JSON.stringify(run.data.output, null, 2)}
        </pre>
      )}
    </div>
  );
}
