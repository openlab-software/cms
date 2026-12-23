import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { api, type Fragment, type Redirect, type VersionSummary, type Workflow } from '@/lib/api';
import { ask, Badge, Button, Check, ErrorBox, Field, PageHead, styles, SelectField, statusTone, Table, TableBody, TableHeader, Td, Th, Tr } from '@/ui/components';

/* ------------------------------------------------------------------ revisões */

interface QueueItem { version: VersionSummary; title: string; path: string; submittedBy: string; submittedAt: string }

export function Reviews() {
  const queue = useQuery({ queryKey: ['reviews'], queryFn: () => api<QueueItem[]>('/reviews'), refetchInterval: 15_000 });
  return (
    <>
      <PageHead title="Revisões" />
      <p className={styles.muted}>Versões enviadas para revisão. Abra no editor para comentar, aprovar ou pedir alterações.</p>
      <ErrorBox error={queue.error} />
      <Table>
        <TableHeader><Tr><Th>Conteúdo</Th><Th>Versão</Th><Th>Enviado por</Th><Th>Quando</Th><Th /></Tr></TableHeader>
        <TableBody>
          {(queue.data ?? []).length === 0 && <Tr><Td colSpan={5}><span className={styles.muted}>Nada aguardando revisão.</span></Td></Tr>}
          {(queue.data ?? []).map((queueItem) => {
            const kind = queueItem.version.kind === 'FRAGMENT' ? 'fragment' : 'page';
            return (
              <Tr key={queueItem.version.id}>
                <Td><strong>{queueItem.title || '(sem título)'}</strong><div className={styles.help}>{queueItem.path}</div></Td>
                <Td>v{queueItem.version.versionNumber}{queueItem.version.changeNote ? ` · ${queueItem.version.changeNote}` : ''}</Td>
                <Td>{queueItem.submittedBy}</Td>
                <Td>{queueItem.submittedAt ? new Date(queueItem.submittedAt).toLocaleString('pt-BR') : ''}</Td>
                <Td><Link className={styles.button.secondary} to="/editor/$kind/$itemId" params={{ kind, itemId: queueItem.version.itemId! }}>Revisar</Link></Td>
              </Tr>
            );
          })}
        </TableBody>
      </Table>
      <WorkflowSettings kind="page" label="Páginas" />
      <WorkflowSettings kind="fragment" label="Fragmentos (cabeçalho, rodapé…)" />
    </>
  );
}

function WorkflowSettings({ kind, label }: { kind: 'page' | 'fragment'; label: string }) {
  const queryClient = useQueryClient();
  const workflow = useQuery({ queryKey: ['workflow', kind], queryFn: () => api<Workflow>(`/workflows/${kind}`) });
  const [form, setForm] = useState<Workflow & { approversText: string }>({ requireApproval: false, allowSelfApproval: true, approvers: [], approversText: '' });
  useEffect(() => { if (workflow.data) setForm({ ...workflow.data, approversText: workflow.data.approvers.join(', ') }); }, [workflow.data]);
  const save = useMutation({
    mutationFn: () => api(`/workflows/${kind}`, { method: 'PUT', body: { ...form, approvers: form.approversText.split(',').map((part) => part.trim()).filter(Boolean) } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['workflow', kind] }),
  });
  return (
    <form className={styles.card} onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
      <h2>Regras de aprovação · {label}</h2>
      <Check isSelected={form.requireApproval} onChange={(value) => setForm({ ...form, requireApproval: value })}>Exigir aprovação antes de publicar ou agendar</Check>
      {form.requireApproval && <>
        <Check isSelected={form.allowSelfApproval} onChange={(value) => setForm({ ...form, allowSelfApproval: value })}>Quem enviou pode aprovar a própria versão</Check>
        <Field label="Quem pode aprovar (nomes separados por vírgula; vazio = qualquer pessoa)" value={form.approversText}
          onChange={(value) => setForm({ ...form, approversText: value })} description="MVP sem login: vale o nome informado em “Seu nome (auditoria)”." />
      </>}
      <div><Button type="submit" variant="primary" isDisabled={save.isPending}>Salvar regras</Button></div>
      {save.isSuccess && <div className={styles.alert.ok}>Regras salvas.</div>}
      <ErrorBox error={save.error ?? workflow.error} />
    </form>
  );
}

/* ------------------------------------------------------------------ fragmentos */

export function Fragments() {
  const queryClient = useQueryClient();
  const list = useQuery({ queryKey: ['fragments'], queryFn: () => api<{ items: Fragment[] }>('/content/fragment') });
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const create = useMutation({
    mutationFn: () => api('/content/fragment', { method: 'POST', body: { code, name, attributes: { placement: { slot: 'none' } } } }),
    onSuccess: () => { setCode(''); setName(''); void queryClient.invalidateQueries({ queryKey: ['fragments'] }); },
  });
  const remove = useMutation({ mutationFn: (id: string) => api(`/content/fragment/${id}`, { method: 'DELETE' }), onSuccess: () => queryClient.invalidateQueries({ queryKey: ['fragments'] }) });
  const SLOT: Record<string, string> = { header: 'Cabeçalho', footer: 'Rodapé', none: 'Inserido por bloco' };
  return (
    <>
      <PageHead title="Fragmentos" />
      <p className={styles.muted}>Trechos reaproveitados em várias páginas: cabeçalho, rodapé, avisos. Editados no mesmo editor e com o mesmo fluxo de versões das páginas.</p>
      <ErrorBox error={list.error ?? remove.error} />
      <Table>
        <TableHeader><Tr><Th>Nome</Th><Th>Código</Th><Th>Posição</Th><Th>Publicado</Th><Th>Rascunho</Th><Th /></Tr></TableHeader>
        <TableBody>{(list.data?.items ?? []).map((fragment) => (
          <Tr key={fragment.id}>
            <Td><Link to="/editor/$kind/$itemId" params={{ kind: 'fragment', itemId: fragment.id }}>{fragment.name}</Link></Td>
            <Td><code>{fragment.code}</code></Td>
            <Td>{SLOT[fragment.attributes?.placement?.slot ?? 'none']}{fragment.attributes?.placement?.scope === 'PREFIX' ? ` · ${(fragment.attributes.placement.prefixes ?? []).join(', ')}` : ''}</Td>
            <Td>{fragment.publishedVersion ? <Badge tone="ok">v{fragment.publishedVersion.versionNumber}</Badge> : <Badge>não</Badge>}</Td>
            <Td>{fragment.draftVersion ? <Badge tone={statusTone(fragment.draftVersion.status)}>{fragment.draftVersion.status} v{fragment.draftVersion.versionNumber}</Badge> : '—'}</Td>
            <Td><Button variant="ghost" onPress={() => { ask(`Excluir o fragmento ${fragment.name}?`, () => remove.mutate(fragment.id)); }}>Excluir</Button></Td>
          </Tr>
        ))}</TableBody>
      </Table>
      <form className={styles.card} onSubmit={(event) => { event.preventDefault(); create.mutate(); }}>
        <h2>Novo fragmento</h2>
        <div className={styles.grid}>
          <Field label="Nome" value={name} onChange={(value) => { setName(value); if (!code) setCode(value.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')); }} isRequired />
          <Field label="Código" value={code} onChange={setCode} description="Usado pelo bloco Fragmento. Ex.: aviso-topo" isRequired />
        </div>
        <div><Button type="submit" variant="primary" isDisabled={!code || !name || create.isPending}>Criar</Button></div>
        <ErrorBox error={create.error} />
      </form>
    </>
  );
}

/* ------------------------------------------------------------------ redirects */

const EMPTY = { sourcePath: '', matchType: 'EXACT', targetKind: 'URL', targetUrl: '', targetPageId: '', statusCode: 301, preserveQuery: true, priority: 100, active: true };

export function Redirects() {
  const queryClient = useQueryClient();
  const list = useQuery({ queryKey: ['redirects'], queryFn: () => api<{ items: Redirect[] }>('/redirects') });
  const pages = useQuery({ queryKey: ['pages'], queryFn: () => api<{ items: { id: string; routes: { fullPath: string; isPattern: boolean }[] }[] }>('/pages') });
  const [form, setForm] = useState<typeof EMPTY & { id?: string }>(EMPTY);
  const [testUrl, setTestUrl] = useState('/');
  const save = useMutation({
    mutationFn: () => api(form.id ? `/redirects/${form.id}` : '/redirects', { method: form.id ? 'PUT' : 'POST', body: form }),
    onSuccess: () => { setForm(EMPTY); void queryClient.invalidateQueries({ queryKey: ['redirects'] }); },
  });
  const remove = useMutation({ mutationFn: (id: string) => api(`/redirects/${id}`, { method: 'DELETE' }), onSuccess: () => queryClient.invalidateQueries({ queryKey: ['redirects'] }) });
  const test = useMutation({ mutationFn: () => api<{ outcome: string; location: string; statusCode: number; chain: string[] }>('/redirects/test', { method: 'POST', body: { url: testUrl } }) });
  const pageOptions = (pages.data?.items ?? []).filter((page) => page.routes[0] && !page.routes[0].isPattern).map((page) => ({ value: page.id, label: page.routes[0].fullPath }));
  const OUTCOME: Record<string, string> = { PAGE: 'Abre uma página', REDIRECT: 'Redireciona', GONE: 'Removido (410)', NOT_FOUND: 'Não encontrado (404)' };
  return (
    <>
      <PageHead title="Redirects" />
      <form className={styles.card} onSubmit={(event) => { event.preventDefault(); test.mutate(); }}>
        <h2>Testar um endereço</h2>
        <div className={styles.rowEnd}>
          <div style={{ flex: 1 }}><Field label="Caminho ou URL" value={testUrl} onChange={setTestUrl} /></div>
          <Button type="submit">Testar</Button>
        </div>
        {test.data && <div className={test.data.outcome === 'NOT_FOUND' ? styles.alert.error : styles.alert.ok}>
          {OUTCOME[test.data.outcome] ?? test.data.outcome} · {test.data.statusCode} {test.data.location}
          {test.data.chain.length > 0 && <ul>{test.data.chain.map((step, i) => <li key={i}>{step}</li>)}</ul>}
        </div>}
        <ErrorBox error={test.error} />
      </form>
      <form className={styles.card} onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
        <h2>{form.id ? 'Editar redirect' : 'Novo redirect'}</h2>
        <div className={styles.grid}>
          <Field label={form.matchType === 'REGEX' ? 'Expressão regular' : 'De (caminho)'} value={form.sourcePath} onChange={(value) => setForm({ ...form, sourcePath: value })} isRequired
            description={form.matchType === 'REGEX' ? 'Ex.: ^/noticias/(\\d+)$ — use $1 no destino' : 'Ex.: /promocao'} />
          <SelectField label="Tipo" value={form.matchType} onChange={(value) => setForm({ ...form, matchType: value })}
            options={[{ value: 'EXACT', label: 'Exato' }, { value: 'PREFIX', label: 'Prefixo (e tudo abaixo)' }, { value: 'REGEX', label: 'Expressão regular' }]} />
          <SelectField label="Destino" value={form.targetKind} onChange={(value) => setForm({ ...form, targetKind: value, statusCode: value === 'GONE' ? 410 : form.statusCode === 410 ? 301 : form.statusCode })}
            options={[{ value: 'URL', label: 'Caminho ou URL' }, { value: 'PAGE', label: 'Página do site' }, { value: 'GONE', label: 'Removido (410)' }]} />
          {form.targetKind === 'URL' && <Field label="Para" value={form.targetUrl} onChange={(value) => setForm({ ...form, targetUrl: value })} isRequired />}
          {form.targetKind === 'PAGE' && <SelectField label="Página" value={form.targetPageId} onChange={(value) => setForm({ ...form, targetPageId: value })}
            options={[{ value: '', label: '— escolha —' }, ...pageOptions]} description="Segue a página se ela mudar de endereço" />}
          {form.targetKind !== 'GONE' && <SelectField label="Código" value={String(form.statusCode)} onChange={(value) => setForm({ ...form, statusCode: Number(value) })}
            options={[{ value: '301', label: '301 · permanente' }, { value: '302', label: '302 · temporário' }, { value: '307', label: '307 · temporário (mantém método)' }, { value: '308', label: '308 · permanente (mantém método)' }]} />}
          <Field label="Prioridade (regex: menor primeiro)" type="number" value={String(form.priority)} onChange={(value) => setForm({ ...form, priority: Number(value) || 100 })} />
        </div>
        <div className={styles.row}>
          <Check isSelected={form.preserveQuery} onChange={(value) => setForm({ ...form, preserveQuery: value })}>Manter parâmetros da URL (?utm…)</Check>
          <Check isSelected={form.active} onChange={(value) => setForm({ ...form, active: value })}>Ativo</Check>
        </div>
        <div className={styles.row}>
          <Button type="submit" variant="primary" isDisabled={!form.sourcePath || save.isPending}>{form.id ? 'Salvar' : 'Criar'}</Button>
          {form.id && <Button variant="ghost" onPress={() => setForm(EMPTY)}>Cancelar edição</Button>}
        </div>
        <ErrorBox error={save.error} />
      </form>
      <ErrorBox error={list.error ?? remove.error} />
      <Table>
        <TableHeader><Tr><Th>De</Th><Th>Para</Th><Th>Código</Th><Th>Acessos</Th><Th /></Tr></TableHeader>
        <TableBody>{(list.data?.items ?? []).map((redirect) => (
          <Tr key={redirect.id} style={redirect.active ? undefined : { opacity: 0.5 }}>
            <Td><code>{redirect.sourcePath}</code> <span className={styles.help}>{redirect.matchType.toLowerCase()}</span></Td>
            <Td>{redirect.targetKind === 'GONE' ? 'removido' : redirect.targetKind === 'PAGE' ? `página ${pageOptions.find((page) => page.value === redirect.targetPageId)?.label ?? '(excluída)'}` : redirect.targetUrl}</Td>
            <Td>{redirect.statusCode}</Td>
            <Td>{redirect.hitCount}</Td>
            <Td><div className={styles.row}>
              <Button variant="ghost" onPress={() => setForm({ ...EMPTY, ...redirect })}>Editar</Button>
              <Button variant="ghost" onPress={() => { ask(`Excluir o redirect de ${redirect.sourcePath}?`, () => remove.mutate(redirect.id)); }}>Excluir</Button>
            </div></Td>
          </Tr>
        ))}</TableBody>
      </Table>
    </>
  );
}
