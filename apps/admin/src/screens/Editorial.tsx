import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import type { Placement } from '@cms/layout-engine';
import { api, type Redirect, type VersionSummary, type Workflow } from '@/lib/api';
import { usePeople, usePersonName } from '@/lib/people';
import { can, canChange } from '@/lib/session';
import { useFragments, usePageOptions } from '@/lib/content';
import { slugify, toPath } from '@/lib/text';
import {
  ask,
  Badge,
  Button,
  ErrorBox,
  Field,
  PageHead,
  styles,
  statusTone,
  Table,
  TableBody,
  TableHeader,
  Td,
  Th,
  Tr,
} from '@/ui/components';
import {
  ChoiceField,
  MoreOptions,
  PickerField,
  StepperField,
  TagsField,
  ToggleField,
} from '@/ui/fields';

/* ------------------------------------------------------------------ revisões */

interface QueueItem {
  version: VersionSummary;
  title: string;
  path: string;
  submittedBy: string;
  submittedAt: string;
}

export function Reviews() {
  const nameOf = usePersonName();
  const queue = useQuery({
    queryKey: ['reviews'],
    queryFn: () => api<QueueItem[]>('/reviews'),
    refetchInterval: 15_000,
  });
  return (
    <>
      <PageHead title="Revisões" />
      <p className={styles.muted}>
        Versões enviadas para revisão. Abra no editor para comentar, aprovar ou pedir
        alterações.
      </p>
      <ErrorBox error={queue.error} />
      <Table>
        <TableHeader>
          <Tr>
            <Th>Conteúdo</Th>
            <Th>Versão</Th>
            <Th>Enviado por</Th>
            <Th>Quando</Th>
            <Th />
          </Tr>
        </TableHeader>
        <TableBody>
          {(queue.data ?? []).length === 0 && (
            <Tr>
              <Td colSpan={5}>
                <span className={styles.muted}>Nada aguardando revisão.</span>
              </Td>
            </Tr>
          )}
          {(queue.data ?? []).map((queueItem) => {
            const kind = queueItem.version.kind === 'FRAGMENT' ? 'fragment' : 'page';
            return (
              <Tr key={queueItem.version.id}>
                <Td>
                  <strong>{queueItem.title || '(sem título)'}</strong>
                  <div className={styles.help}>{queueItem.path}</div>
                </Td>
                <Td>
                  v{queueItem.version.versionNumber}
                  {queueItem.version.changeNote
                    ? ` · ${queueItem.version.changeNote}`
                    : ''}
                </Td>
                <Td>{nameOf(queueItem.submittedBy)}</Td>
                <Td>
                  {queueItem.submittedAt
                    ? new Date(queueItem.submittedAt).toLocaleString('pt-BR')
                    : ''}
                </Td>
                <Td>
                  <Link
                    className={styles.button.secondary}
                    to="/editor/$kind/$itemId"
                    params={{ kind, itemId: queueItem.version.itemId! }}
                  >
                    Revisar
                  </Link>
                </Td>
              </Tr>
            );
          })}
        </TableBody>
      </Table>
      {can('ADMIN') && (
        <>
          <WorkflowSettings kind="page" label="Páginas" />
          <WorkflowSettings kind="fragment" label="Fragmentos (cabeçalho, rodapé…)" />
        </>
      )}
    </>
  );
}

function WorkflowSettings({ kind, label }: { kind: 'page' | 'fragment'; label: string }) {
  const queryClient = useQueryClient();
  const workflow = useQuery({
    queryKey: ['workflow', kind],
    queryFn: () => api<Workflow>(`/workflows/${kind}`),
  });
  const [form, setForm] = useState<Workflow>({
    requireApproval: false,
    allowSelfApproval: true,
    approvers: [],
  });
  useEffect(() => {
    if (workflow.data) setForm(workflow.data);
  }, [workflow.data]);
  const known = usePeople().data ?? [];
  // nomes escolhidos antes de existir login não são de ninguém: aparecem para sair da
  // lista
  const people = [
    ...known.map(({ id, name }) => ({ value: id, label: name })),
    ...form.approvers
      .filter((approver) => !known.some(({ id }) => id === approver))
      .map((approver) => ({ value: approver, label: `${approver} (sem conta)` })),
  ];
  const save = useMutation({
    mutationFn: () => api(`/workflows/${kind}`, { method: 'PUT', body: form }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['workflow', kind] }),
  });
  return (
    <form
      className={styles.card}
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate();
      }}
    >
      <h2>Regras de aprovação · {label}</h2>
      <ToggleField
        label="Exigir aprovação antes de publicar ou agendar"
        value={form.requireApproval}
        onChange={(value) => setForm({ ...form, requireApproval: value })}
      />
      {form.requireApproval && (
        <>
          <ToggleField
            label="Quem enviou pode aprovar a própria versão"
            value={form.allowSelfApproval}
            onChange={(value) => setForm({ ...form, allowSelfApproval: value })}
          />
          <TagsField
            label="Quem pode aprovar"
            value={form.approvers}
            onChange={(approvers) => setForm({ ...form, approvers })}
            options={people}
            placeholder="Adicionar pessoa"
            description={
              form.approvers.length
                ? 'Só estas pessoas aprovam, e precisam do papel de Publicador.'
                : 'Sem ninguém na lista, qualquer Publicador pode aprovar.'
            }
          />
        </>
      )}
      <div>
        <Button type="submit" variant="primary" isDisabled={save.isPending}>
          Salvar regras
        </Button>
      </div>
      {save.isSuccess && <div className={styles.alert.ok}>Regras salvas.</div>}
      <ErrorBox error={save.error ?? workflow.error} />
    </form>
  );
}

/* ------------------------------------------------------------------ fragmentos */

const pagesOf = ({ slot = 'none', scope, prefixes = [] }: Placement = {}) => {
  if (slot === 'none') return '';
  if (scope === 'PREFIX') return ` · ${prefixes.join(', ')}`;
  const except = scope === 'EXCEPT' ? `, menos ${prefixes.join(', ')}` : '';
  return ` · todas as páginas${except}`;
};

export function Fragments() {
  const queryClient = useQueryClient();
  const list = useFragments();
  const [name, setName] = useState('');
  const taken = (list.data?.items ?? []).map((fragment) => fragment.code);
  /**
   * O código só identifica o fragmento por dentro: sai do nome, com número se já existir.
   */
  const newCode = () => {
    const base = slugify(name).replace(/^[^a-z]+/, '') || 'fragmento';
    let code = base;
    for (let i = 2; taken.includes(code); i++) code = `${base}-${i}`;
    return code;
  };
  const create = useMutation({
    mutationFn: () =>
      api('/content/fragment', {
        method: 'POST',
        body: {
          code: newCode(),
          name: name.trim(),
          attributes: { placement: { slot: 'none' } },
        },
      }),
    onSuccess: () => {
      setName('');
      void queryClient.invalidateQueries({ queryKey: ['fragments'] });
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/content/fragment/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['fragments'] }),
  });
  const SLOT: Record<string, string> = {
    header: 'Cabeçalho',
    footer: 'Rodapé',
    none: 'Inserido por bloco',
  };
  return (
    <>
      <PageHead title="Fragmentos" />
      <p className={styles.muted}>
        Trechos reaproveitados em várias páginas: cabeçalho, rodapé, avisos. Editados no
        mesmo editor e com o mesmo fluxo de versões das páginas.
      </p>
      <ErrorBox error={list.error ?? remove.error} />
      <Table>
        <TableHeader>
          <Tr>
            <Th>Nome</Th>
            <Th>Posição</Th>
            <Th>Publicado</Th>
            <Th>Rascunho</Th>
            <Th />
          </Tr>
        </TableHeader>
        <TableBody>
          {(list.data?.items ?? []).map((fragment) => (
            <Tr key={fragment.id}>
              <Td>
                <Link
                  to="/editor/$kind/$itemId"
                  params={{ kind: 'fragment', itemId: fragment.id }}
                >
                  {fragment.name}
                </Link>
              </Td>
              <Td>
                {SLOT[fragment.attributes?.placement?.slot ?? 'none']}
                {pagesOf(fragment.attributes?.placement)}
              </Td>
              <Td>
                {fragment.publishedVersion ? (
                  <Badge tone="ok">v{fragment.publishedVersion.versionNumber}</Badge>
                ) : (
                  <Badge>não</Badge>
                )}
              </Td>
              <Td>
                {fragment.draftVersion ? (
                  <Badge tone={statusTone(fragment.draftVersion.status)}>
                    {fragment.draftVersion.status} v{fragment.draftVersion.versionNumber}
                  </Badge>
                ) : (
                  '—'
                )}
              </Td>
              <Td>
                {canChange(fragment) && (
                  <Button
                    variant="ghost"
                    onPress={() => {
                      ask(`Excluir o fragmento ${fragment.name}?`, () =>
                        remove.mutate(fragment.id),
                      );
                    }}
                  >
                    Excluir
                  </Button>
                )}
              </Td>
            </Tr>
          ))}
        </TableBody>
      </Table>
      {can('EDITOR') && (
        <form
          className={styles.card}
          onSubmit={(event) => {
            event.preventDefault();
            create.mutate();
          }}
        >
          <h2>Novo fragmento</h2>
          <div className={styles.grid}>
            <Field
              label="Nome"
              value={name}
              onChange={setName}
              isRequired
              placeholder="Aviso do topo"
              description="É por este nome que você o encontra ao montar uma página."
            />
          </div>
          <div>
            <Button
              type="submit"
              variant="primary"
              isDisabled={!name.trim() || !list.data || create.isPending}
            >
              Criar
            </Button>
          </div>
          <ErrorBox error={create.error} />
        </form>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ redirects */

const EMPTY = {
  sourcePath: '',
  matchType: 'EXACT',
  targetKind: 'PAGE',
  targetUrl: '',
  targetPageId: '',
  statusCode: 301,
  preserveQuery: true,
  priority: 100,
  active: true,
};
type RedirectForm = typeof EMPTY & { id?: string };
const MATCH_LABEL: Record<string, string> = {
  EXACT: '',
  PREFIX: 'e subpáginas',
  REGEX: 'padrão',
};
const isPermanent = (statusCode: number) => statusCode === 301 || statusCode === 308;
const keepsMethod = (statusCode: number) => statusCode === 307 || statusCode === 308;
const statusOf = (permanent: boolean, method: boolean) =>
  permanent ? (method ? 308 : 301) : method ? 307 : 302;

export function Redirects() {
  const queryClient = useQueryClient();
  const list = useQuery({
    queryKey: ['redirects'],
    queryFn: () => api<{ items: Redirect[] }>('/redirects'),
  });
  const pages = usePageOptions();
  const [form, setForm] = useState<RedirectForm>(EMPTY);
  const [testUrl, setTestUrl] = useState('/');
  const formRef = useRef<HTMLFormElement>(null);
  const set = (patch: Partial<RedirectForm>) => setForm({ ...form, ...patch });
  const save = useMutation({
    mutationFn: () =>
      api(form.id ? `/redirects/${form.id}` : '/redirects', {
        method: form.id ? 'PUT' : 'POST',
        body: {
          ...form,
          sourcePath:
            form.matchType === 'REGEX' ? form.sourcePath : toPath(form.sourcePath),
        },
      }),
    onSuccess: () => {
      setForm(EMPTY);
      void queryClient.invalidateQueries({ queryKey: ['redirects'] });
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/redirects/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['redirects'] }),
  });
  const test = useMutation({
    mutationFn: () =>
      api<{ outcome: string; location: string; statusCode: number; chain: string[] }>(
        '/redirects/test',
        { method: 'POST', body: { url: testUrl } },
      ),
  });
  const OUTCOME: Record<string, string> = {
    PAGE: 'Abre uma página',
    REDIRECT: 'Leva para outro endereço',
    GONE: 'Avisa que foi removido (410)',
    NOT_FOUND: 'Página não encontrada (404)',
  };
  const isRegex = form.matchType === 'REGEX';
  const hasTarget =
    form.targetKind === 'GONE' ||
    (form.targetKind === 'PAGE' ? !!form.targetPageId : !!form.targetUrl.trim());
  return (
    <>
      <PageHead title="Redirects" />
      <p className={styles.muted}>
        Levam quem abre um endereço antigo para o lugar certo. Ao mudar o endereço de uma
        página, o redirect é criado sozinho.
      </p>
      {can('PUBLISHER') && (
        <form
          ref={formRef}
          className={styles.card}
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate();
          }}
        >
          <h2>{form.id ? 'Editar redirect' : 'Novo redirect'}</h2>
          <div className={styles.grid}>
            <ChoiceField
              label="O que redirecionar"
              value={form.matchType}
              onChange={(matchType) => set({ matchType })}
              options={[
                { value: 'EXACT', label: 'Um endereço' },
                { value: 'PREFIX', label: 'Com subpáginas' },
                { value: 'REGEX', label: 'Padrão' },
              ]}
              description={
                isRegex
                  ? 'Para quem conhece expressões regulares.'
                  : form.matchType === 'PREFIX'
                    ? 'Vale para o endereço e para os que começam com ele.'
                    : 'Vale só para o endereço exato.'
              }
            />
            <Field
              label={isRegex ? 'Expressão regular' : 'Endereço antigo'}
              value={form.sourcePath}
              onChange={(sourcePath) => set({ sourcePath })}
              isRequired
              placeholder={isRegex ? '^/noticias/(\\d+)$' : '/promocao'}
              onBlur={() => {
                if (!isRegex) set({ sourcePath: toPath(form.sourcePath) });
              }}
              description={
                isRegex
                  ? 'O que ficar entre parênteses entra no destino como $1.'
                  : 'Pode colar o endereço completo.'
              }
            />
          </div>
          <div className={styles.grid}>
            <ChoiceField
              label="Para onde vai"
              value={form.targetKind}
              onChange={(targetKind) =>
                set({
                  targetKind,
                  statusCode:
                    targetKind === 'GONE'
                      ? 410
                      : form.statusCode === 410
                        ? 301
                        : form.statusCode,
                })
              }
              options={[
                { value: 'PAGE', label: 'Página' },
                { value: 'URL', label: 'Outro endereço' },
                { value: 'GONE', label: 'Removido' },
              ]}
              description={
                form.targetKind === 'GONE'
                  ? 'Avisa visitantes e buscadores que o conteúdo não existe mais.'
                  : undefined
              }
            />
            {form.targetKind === 'URL' && (
              <Field
                label="Endereço de destino"
                value={form.targetUrl}
                onChange={(targetUrl) => set({ targetUrl })}
                isRequired
                placeholder={isRegex ? '/blog/$1' : 'https://exemplo.com.br'}
              />
            )}
            {form.targetKind === 'PAGE' && (
              <PickerField
                label="Página de destino"
                value={form.targetPageId}
                onChange={(targetPageId) => set({ targetPageId })}
                isLoading={pages.isLoading}
                placeholder="Escolha a página"
                emptyText="Nenhuma página com esse nome."
                options={pages.options.map((page) => ({
                  value: page.id,
                  label: page.label,
                  hint: page.hint,
                }))}
                description="Se a página mudar de endereço, o redirect acompanha."
              />
            )}
            {form.targetKind !== 'GONE' && (
              <ChoiceField
                label="Por quanto tempo"
                value={isPermanent(form.statusCode) ? 'YES' : 'NO'}
                onChange={(value) =>
                  set({
                    statusCode: statusOf(value === 'YES', keepsMethod(form.statusCode)),
                  })
                }
                options={[
                  { value: 'YES', label: 'Para sempre' },
                  { value: 'NO', label: 'Temporário' },
                ]}
                description={
                  isPermanent(form.statusCode)
                    ? 'Buscadores trocam o endereço antigo pelo novo.'
                    : 'Buscadores continuam mostrando o endereço antigo.'
                }
              />
            )}
            <ToggleField
              label="Ativo"
              value={form.active}
              onChange={(active) => set({ active })}
            />
          </div>
          <MoreOptions>
            <ToggleField
              label="Manter parâmetros do endereço"
              value={form.preserveQuery}
              onChange={(preserveQuery) => set({ preserveQuery })}
              description="Leva junto o que vem depois do ?, como os códigos de campanha."
            />
            {form.targetKind !== 'GONE' && (
              <ToggleField
                label="Manter envios de formulário"
                value={keepsMethod(form.statusCode)}
                onChange={(value) =>
                  set({ statusCode: statusOf(isPermanent(form.statusCode), value) })
                }
                description="Usa os códigos 307 e 308, para integrações que enviam dados."
              />
            )}
            {isRegex && (
              <StepperField
                label="Prioridade"
                value={form.priority}
                minimum={1}
                maximum={1000}
                step={10}
                onChange={(priority) => set({ priority: priority ?? 100 })}
                description="Se dois padrões servirem, vale o de número menor."
              />
            )}
          </MoreOptions>
          <div className={styles.row}>
            <Button
              type="submit"
              variant="primary"
              isDisabled={!form.sourcePath.trim() || !hasTarget || save.isPending}
            >
              {form.id ? 'Salvar' : 'Criar'}
            </Button>
            {form.id && (
              <Button variant="ghost" onPress={() => setForm(EMPTY)}>
                Cancelar edição
              </Button>
            )}
          </div>
          <ErrorBox error={save.error ?? pages.error} />
        </form>
      )}
      <form
        className={styles.card}
        onSubmit={(event) => {
          event.preventDefault();
          test.mutate();
        }}
      >
        <h2>Testar um endereço</h2>
        <div className={styles.rowEnd}>
          <div style={{ flex: '1 1 240px' }}>
            <Field
              label="O que acontece ao abrir"
              value={testUrl}
              onChange={setTestUrl}
              onBlur={() => setTestUrl(toPath(testUrl))}
            />
          </div>
          <Button type="submit" isDisabled={!testUrl.trim() || test.isPending}>
            Testar
          </Button>
        </div>
        {test.data && (
          <div
            className={
              test.data.outcome === 'NOT_FOUND' ? styles.alert.error : styles.alert.ok
            }
            role="status"
          >
            {OUTCOME[test.data.outcome] ?? test.data.outcome}
            {test.data.location && `: ${test.data.location}`}
            {test.data.chain.length > 0 && (
              <ul>
                {test.data.chain.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ul>
            )}
          </div>
        )}
        <ErrorBox error={test.error} />
      </form>
      <ErrorBox error={list.error ?? remove.error} />
      <Table>
        <TableHeader>
          <Tr>
            <Th>De</Th>
            <Th>Para</Th>
            <Th>Duração</Th>
            <Th>Acessos</Th>
            <Th />
          </Tr>
        </TableHeader>
        <TableBody>
          {list.data?.items.length === 0 && (
            <Tr>
              <Td colSpan={5}>
                <span className={styles.muted}>Nenhum redirect ainda.</span>
              </Td>
            </Tr>
          )}
          {(list.data?.items ?? []).map((redirect) => (
            <Tr key={redirect.id}>
              <Td>
                <code>{redirect.sourcePath}</code>{' '}
                <span className={styles.help}>
                  {MATCH_LABEL[redirect.matchType] ?? redirect.matchType}
                </span>
                {!redirect.active && (
                  <>
                    {' '}
                    <Badge>desligado</Badge>
                  </>
                )}
              </Td>
              <Td>
                {redirect.targetKind === 'GONE'
                  ? 'Removido'
                  : redirect.targetKind === 'PAGE'
                    ? (pages.options.find((page) => page.id === redirect.targetPageId)
                        ?.label ?? (pages.isLoading ? '…' : 'Página excluída'))
                    : redirect.targetUrl}
              </Td>
              <Td>
                {redirect.targetKind === 'GONE'
                  ? '—'
                  : isPermanent(redirect.statusCode)
                    ? 'Para sempre'
                    : 'Temporário'}{' '}
                <span className={styles.help}>{redirect.statusCode}</span>
              </Td>
              <Td>{redirect.hitCount}</Td>
              <Td>
                {can('PUBLISHER') && (
                  <div className={styles.row}>
                    <Button
                      variant="ghost"
                      onPress={() => {
                        setForm({ ...EMPTY, ...redirect });
                        formRef.current?.scrollIntoView({ block: 'start' });
                      }}
                    >
                      Editar
                    </Button>
                    <Button
                      variant="ghost"
                      onPress={() => {
                        ask(`Excluir o redirect de ${redirect.sourcePath}?`, () =>
                          remove.mutate(redirect.id),
                        );
                      }}
                    >
                      Excluir
                    </Button>
                  </div>
                )}
              </Td>
            </Tr>
          ))}
        </TableBody>
      </Table>
    </>
  );
}
