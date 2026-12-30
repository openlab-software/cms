import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { Pin } from 'lucide-react';
import { useMemo, useState } from 'react';
import { api, type Installation, type JsonSchema, type PluginPackage } from '@/lib/api';
import {
  AFTER_INSTALL,
  CATEGORIES,
  useInstallations,
  usePanels,
  usePins,
  useStore,
  type Panel,
} from '@/lib/plugins';
import { can } from '@/lib/session';
import {
  Button,
  Check,
  ErrorBox,
  Field,
  PageHead,
  SelectField,
  styles,
} from '@/ui/components';
import { MoreOptions } from '@/ui/fields';
import { brandStyle, PluginLogo } from '@/ui/PluginLogo';
import { SchemaForm } from '@/ui/SchemaForm';
import { Uninstall } from './PluginAbout';
import * as css from './plugins.css';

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
  'site.actions:write': 'Receber dados enviados pelos visitantes do site',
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

/** Plugins do site e, para quem administra, os que dá para instalar. */
export function Plugins() {
  const panels = usePanels();
  const store = useStore();
  const installations = useInstallations();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const matches = (plugin: { name: string; summary: string; category: string }) =>
    (!category || plugin.category === category) &&
    plain(`${plugin.name} ${plugin.summary}`).includes(plain(search));
  const active = (panels.data ?? []).filter(matches);
  const taken = new Set((panels.data ?? []).map(({ pluginId }) => pluginId));
  const others = (installations.data ?? []).filter(({ status }) => status !== 'ACTIVE');
  const offers = (store.data ?? []).filter(({ id }) => !taken.has(id));
  const known = [...(panels.data ?? []), ...offers].map((plugin) => plugin.category);
  const shown = offers.filter(matches);
  const isFiltering = !!(search || category);
  return (
    <>
      <PageHead title="Plugins">{can('ADMIN') && <Sync />}</PageHead>
      <div className={css.finder}>
        <Field label="Buscar plugin" type="search" value={search} onChange={setSearch} />
        <SelectField
          label="Tipo"
          value={category}
          onChange={setCategory}
          options={[
            { value: '', label: 'Todos' },
            ...[...new Set(known)].map((value) => ({
              value,
              label: CATEGORIES[value] ?? value,
            })),
          ]}
        />
      </div>
      <ErrorBox error={panels.error ?? store.error ?? installations.error} />
      {others.map((installation) => (
        <Troubled
          key={installation.id}
          installation={installation}
          name={
            store.data?.find(({ id }) => id === installation.pluginId)?.name ??
            installation.pluginId
          }
        />
      ))}
      <section className={css.group} aria-labelledby="no-site">
        <div className={css.groupHead}>
          <h2 id="no-site">No seu site</h2>
        </div>
        {panels.isLoading && <p className={styles.muted}>Carregando…</p>}
        {panels.data && active.length === 0 && (
          <p className={styles.muted}>
            {isFiltering
              ? 'Nenhum plugin do site com essa busca.'
              : can('ADMIN')
                ? 'Nenhum ainda. Escolha um da lista abaixo para começar.'
                : 'Nenhum ainda. Quem administra o site pode instalar.'}
          </p>
        )}
        <ul className={css.covers}>
          {active.map((panel) => (
            <li key={panel.id}>
              <Cover panel={panel} />
            </li>
          ))}
        </ul>
      </section>
      {can('ADMIN') && (
        <section className={css.group} aria-labelledby="para-instalar">
          <div className={css.groupHead}>
            <h2 id="para-instalar">Para instalar</h2>
          </div>
          {store.data && shown.length === 0 && (
            <p className={styles.muted}>
              {isFiltering
                ? 'Nada para instalar com essa busca.'
                : 'Todos os plugins disponíveis já estão no site.'}
            </p>
          )}
          <ul className={css.offers}>
            {shown.map((plugin) => (
              <li key={plugin.id} className={css.offerRow} style={brandOf(plugin)}>
                <span className={css.offerPlate}>
                  <PluginLogo
                    brand={plugin.manifest.brand}
                    name={plugin.name}
                    size={40}
                  />
                </span>
                <div>
                  <h3>
                    <Link
                      className={css.coverLink}
                      to="/plugins/instalar/$pluginId"
                      params={{ pluginId: plugin.id }}
                    >
                      {plugin.name}
                    </Link>
                  </h3>
                  <p>{plugin.summary}</p>
                </div>
                <span className={css.offerAction} aria-hidden>
                  Instalar
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
const brandOf = (plugin: PluginPackage) => brandStyle(plugin.manifest.brand);

function Cover({ panel }: { panel: Panel }) {
  const { pins, toggle } = usePins();
  const isPinned = pins.includes(panel.id);
  const label = `${isPinned ? 'Tirar' : 'Fixar'} ${panel.name} ${
    isPinned ? 'do' : 'no'
  } menu`;
  return (
    <article className={css.cover} style={brandStyle(panel.brand)}>
      <div className={css.coverPlate}>
        <PluginLogo brand={panel.brand} name={panel.name} size={80} />
        <span className={css.pinSpot}>
          <button
            type="button"
            className={css.pin}
            aria-pressed={isPinned}
            aria-label={label}
            title={label}
            onClick={() => toggle(panel.id)}
          >
            <Pin size={18} aria-hidden />
          </button>
        </span>
      </div>
      <div className={css.coverBody}>
        <h3>
          <Link
            className={css.coverLink}
            to="/plugins/$installationId"
            params={{ installationId: panel.id }}
          >
            {panel.name}
          </Link>
        </h3>
        <p>{panel.summary}</p>
      </div>
    </article>
  );
}

const STATUS_LABEL: Record<string, string> = {
  INSTALLING: 'está sendo instalado',
  UNINSTALLING: 'está sendo desinstalado',
  FAILED: 'não foi instalado',
};
/** Instalação que falhou ou ficou no meio do caminho. */
const Troubled = ({
  installation,
  name,
}: {
  installation: Installation;
  name: string;
}) => (
  <div
    className={installation.status === 'FAILED' ? styles.alert.error : styles.alert.info}
  >
    <div className={styles.sheetHead}>
      <p>
        {name} {STATUS_LABEL[installation.status] ?? installation.status}.{' '}
        {installation.lastError}
      </p>
      {installation.status === 'FAILED' && (
        <Uninstall installation={installation} name={name} />
      )}
    </div>
  </div>
);

function Sync() {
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
      {sync.data && sync.data.errors.length === 0 && (
        <span role="status">
          {sync.data.added === 0 ? 'Nada novo.' : `${sync.data.added} a mais na lista.`}
        </span>
      )}
      <Button onPress={() => sync.mutate()} isDisabled={sync.isPending}>
        {sync.isPending ? 'Buscando…' : 'Buscar novos plugins'}
      </Button>
      <ErrorBox
        error={
          sync.error ??
          (sync.data?.errors.length ? new Error(sync.data.errors.join(' · ')) : null)
        }
      />
    </>
  );
}

export function StorePlugin() {
  const { pluginId } = useParams({ from: '/plugins/instalar/$pluginId' });
  const queryClient = useQueryClient();
  const pluginPackage = useQuery({
    queryKey: ['store', pluginId],
    queryFn: () => api<PluginPackage>(`/plugins/store/${pluginId}`),
  });
  const installations = useInstallations();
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
      for (const key of AFTER_INSTALL)
        void queryClient.invalidateQueries({ queryKey: [key] });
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
      <header className={css.banner} style={brandStyle(manifest.brand)}>
        <PluginLogo brand={manifest.brand} name={manifest.name} size={72} />
        <div>
          <h1>{manifest.name}</h1>
          <p>{manifest.summary}</p>
        </div>
        <div className={css.bannerTools}>
          <Link to="/plugins">Todos os plugins</Link>
        </div>
      </header>
      {manifest.description && <p style={{ maxWidth: '70ch' }}>{manifest.description}</p>}
      <p className={styles.muted}>
        {CATEGORIES[manifest.category] ?? manifest.category}, por {manifest.publisher}.
        Versão {manifest.version}.
      </p>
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
            ? 'Instalado. As páginas do plugin já estão no ar. '
            : `A instalação falhou e foi desfeita: ${install.data.lastError} `}
          {install.data.status === 'ACTIVE' && (
            <Link
              to="/plugins/$installationId"
              params={{ installationId: install.data.id }}
            >
              Abrir o painel de {manifest.name}
            </Link>
          )}
        </div>
      )}
      {current ? (
        !install.data && (
          <div className={styles.alert.info}>
            Este plugin já está no site.{' '}
            <Link to="/plugins/$installationId" params={{ installationId: current.id }}>
              Abrir o painel de {manifest.name}
            </Link>
          </div>
        )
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
