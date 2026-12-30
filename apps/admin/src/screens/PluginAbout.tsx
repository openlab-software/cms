import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { api, type Installation, type JsonSchema } from '@/lib/api';
import { siteUrl } from '@/lib/content';
import { AFTER_INSTALL, useInstallations, useStore, type Panel } from '@/lib/plugins';
import { can } from '@/lib/session';
import {
  ask,
  Badge,
  Button,
  ErrorBox,
  statusTone,
  styles,
  Table,
  TableBody,
  Td,
  Tr,
} from '@/ui/components';
import { SchemaForm } from '@/ui/SchemaForm';
import * as css from './plugins.css';

/** O que o plugin pôs no site e, para quem administra, configurações e desinstalação. */
export function PluginAbout({ panel }: { panel: Panel }) {
  const installation = useInstallations().data?.find(({ id }) => id === panel.id);
  const store = useStore();
  const manifest = store.data?.find(({ id }) => id === panel.pluginId)?.manifest;
  return (
    <>
      {panel.description && <p style={{ maxWidth: '70ch' }}>{panel.description}</p>}
      <div className={css.about}>
        <section className={css.formSection}>
          <h2>No site</h2>
          {panel.pages.length > 0 && (
            <ul className={css.places}>
              {panel.pages.map(({ title, path }) => (
                <li key={path}>
                  <span>{title}</span>
                  <a href={siteUrl() + path} target="_blank" rel="noreferrer">
                    {path}
                  </a>
                </li>
              ))}
            </ul>
          )}
          {panel.blocks.length > 0 ? (
            <div>
              <p>Blocos para usar em qualquer página, no editor:</p>
              <ul>
                {panel.blocks.map((name) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
            </div>
          ) : (
            <p className={styles.muted}>Este plugin não acrescenta blocos.</p>
          )}
        </section>
        {installation && manifest && (
          <Settings installation={installation} manifest={manifest} />
        )}
      </div>
      {can('ADMIN') && installation && (
        <Installed installation={installation} name={panel.name} />
      )}
    </>
  );
}

const readable = (value: unknown): string => {
  if (value == null || value === '') return 'Não definido';
  if (typeof value === 'boolean') return value ? 'Sim' : 'Não';
  if (Array.isArray(value)) return value.map(readable).join(', ');
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
};

/**
 * Só edita o que o plugin lê a cada uso. O que entrou nas páginas na instalação (como o
 * endereço) aparece para consulta: mudar aqui não mudaria o site.
 */
function Settings({
  installation,
  manifest,
}: {
  installation: Installation;
  manifest: { settings?: { schema?: JsonSchema }; contributes?: Record<string, unknown> };
}) {
  const queryClient = useQueryClient();
  const schema = manifest.settings?.schema ?? {};
  const [draft, setDraft] = useState(installation.settings ?? {});
  const hasConnection = !!manifest.contributes?.connections;
  const isFixed = ([, property]: [string, JsonSchema]) =>
    hasConnection ||
    property['x-ui']?.installOnly === true ||
    property['x-ui']?.widget === 'path';
  const entries = Object.entries(schema.properties ?? {});
  const fixed = entries.filter(isFixed);
  const free = entries.filter((entry) => !isFixed(entry)).map(([key]) => key);
  const save = useMutation({
    mutationFn: () =>
      api(`/plugins/installations/${installation.id}`, {
        method: 'PATCH',
        body: {
          settings: Object.fromEntries(free.map((key) => [key, draft[key]])),
        },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['installations'] }),
  });
  if (entries.length === 0) return null;
  return (
    <section className={css.formSection}>
      <h2>Configurações</h2>
      {free.length > 0 && (
        <form
          className={styles.stack}
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate();
          }}
        >
          <SchemaForm
            schema={schema}
            only={free}
            value={draft}
            onChange={(next) => {
              save.reset();
              setDraft(next);
            }}
          />
          <div>
            <Button type="submit" variant="primary" isDisabled={save.isPending}>
              {save.isPending ? 'Salvando…' : 'Salvar configurações'}
            </Button>
          </div>
          {save.isSuccess && <p role="status">Configurações salvas.</p>}
          <ErrorBox error={save.error} />
        </form>
      )}
      {fixed.length > 0 && (
        <div>
          <p className={styles.help}>
            Definido na instalação; já faz parte das páginas criadas.
          </p>
          <dl className={styles.facts}>
            {fixed.map(([key, property]) => (
              <div key={key}>
                <dt>{property.title ?? key}</dt>
                <dd>{readable(installation.settings?.[key] ?? property.default)}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  );
}

const STEP_LABEL: Record<string, string> = {
  DONE: 'Feito',
  FAILED: 'Falhou',
  PENDING: 'Pendente',
};

function Installed({ installation, name }: { installation: Installation; name: string }) {
  const [isLogOpen, setIsLogOpen] = useState(false);
  const log = useQuery({
    queryKey: ['install-log', installation.id],
    enabled: isLogOpen,
    queryFn: () =>
      api<
        { operation: string; contributionKey: string; status: string; detail: string }[]
      >(`/plugins/installations/${installation.id}/log`),
  });
  return (
    <section className={css.formSection}>
      <div className={styles.sheetHead}>
        <h2>Instalação</h2>
        {installation.backendUrl && (
          <Badge tone={installation.backendStatus === 'UP' ? 'info' : 'danger'}>
            {installation.backendStatus === 'UP' ? 'Serviço no ar' : 'Serviço fora do ar'}
          </Badge>
        )}
      </div>
      <dl className={styles.facts}>
        <div>
          <dt>Versão</dt>
          <dd>{installation.version}</dd>
        </div>
        <div>
          <dt>Instalado em</dt>
          <dd>{new Date(installation.installedAt).toLocaleDateString('pt-BR')}</dd>
        </div>
        {installation.backendUrl && (
          <div>
            <dt>Endereço do serviço</dt>
            <dd>{installation.backendUrl}</dd>
          </div>
        )}
      </dl>
      <div className={styles.sheetFoot}>
        <Button variant="ghost" onPress={() => setIsLogOpen(!isLogOpen)}>
          {isLogOpen ? 'Ocultar registro' : 'Ver registro da instalação'}
        </Button>
        <Uninstall installation={installation} name={name} />
      </div>
      <ErrorBox error={log.error} />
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
                    {STEP_LABEL[step.status] ?? step.status}
                  </Badge>
                </Td>
                <Td>{step.detail}</Td>
              </Tr>
            ))}
          </TableBody>
        </Table>
      )}
    </section>
  );
}

export function Uninstall({
  installation,
  name,
}: {
  installation: Installation;
  name: string;
}) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const uninstall = useMutation({
    mutationFn: () =>
      api(`/plugins/installations/${installation.id}`, { method: 'DELETE' }),
    onSuccess: () => {
      for (const key of AFTER_INSTALL)
        void queryClient.invalidateQueries({ queryKey: [key] });
      void navigate({ to: '/plugins' });
    },
  });
  return (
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
        {uninstall.isPending ? 'Desinstalando…' : 'Desinstalar'}
      </Button>
      <ErrorBox error={uninstall.error} />
    </span>
  );
}
