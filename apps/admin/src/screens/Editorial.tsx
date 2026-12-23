import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { api, type Fragment, type Redirect, type VersionSummary, type Workflow } from '../lib/api';
import { ask, Badge, Button, Check, ErrorBox, Field, PageHead, s, SelectField, statusTone, Table, TableBody, TableHeader, Td, Th, Tr } from '../ui/components';

/* ------------------------------------------------------------------ revisões */

interface QueueItem { version: VersionSummary; title: string; path: string; submittedBy: string; submittedAt: string }

export function Reviews() {
  const queue = useQuery({ queryKey: ['reviews'], queryFn: () => api<QueueItem[]>('/reviews'), refetchInterval: 15_000 });
  return (
    <>
      <PageHead title="Revisões" />
      <p className={s.muted}>Versões enviadas para revisão. Abra no editor para comentar, aprovar ou pedir alterações.</p>
      <ErrorBox error={queue.error} />
      <Table>
        <TableHeader><Tr><Th>Conteúdo</Th><Th>Versão</Th><Th>Enviado por</Th><Th>Quando</Th><Th /></Tr></TableHeader>
        <TableBody>
          {(queue.data ?? []).length === 0 && <Tr><Td colSpan={5}><span className={s.muted}>Nada aguardando revisão.</span></Td></Tr>}
          {(queue.data ?? []).map((q) => {
            const kind = q.version.kind === 'FRAGMENT' ? 'fragment' : 'page';
            return (
              <Tr key={q.version.id}>
                <Td><strong>{q.title || '(sem título)'}</strong><div className={s.help}>{q.path}</div></Td>
                <Td>v{q.version.versionNumber}{q.version.changeNote ? ` · ${q.version.changeNote}` : ''}</Td>
                <Td>{q.submittedBy}</Td>
                <Td>{q.submittedAt ? new Date(q.submittedAt).toLocaleString('pt-BR') : ''}</Td>
                <Td><Link className={s.btn.secondary} to="/editor/$kind/$itemId" params={{ kind, itemId: q.version.itemId! }}>Revisar</Link></Td>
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
  const qc = useQueryClient();
  const wf = useQuery({ queryKey: ['workflow', kind], queryFn: () => api<Workflow>(`/workflows/${kind}`) });
  const [form, setForm] = useState<Workflow & { approversText: string }>({ requireApproval: false, allowSelfApproval: true, approvers: [], approversText: '' });
  useEffect(() => { if (wf.data) setForm({ ...wf.data, approversText: wf.data.approvers.join(', ') }); }, [wf.data]);
  const save = useMutation({
    mutationFn: () => api(`/workflows/${kind}`, { method: 'PUT', body: { ...form, approvers: form.approversText.split(',').map((x) => x.trim()).filter(Boolean) } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['workflow', kind] }),
  });
  return (
    <form className={s.card} onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <h2>Regras de aprovação · {label}</h2>
      <Check isSelected={form.requireApproval} onChange={(v) => setForm({ ...form, requireApproval: v })}>Exigir aprovação antes de publicar ou agendar</Check>
      {form.requireApproval && <>
        <Check isSelected={form.allowSelfApproval} onChange={(v) => setForm({ ...form, allowSelfApproval: v })}>Quem enviou pode aprovar a própria versão</Check>
        <Field label="Quem pode aprovar (nomes separados por vírgula; vazio = qualquer pessoa)" value={form.approversText}
          onChange={(v) => setForm({ ...form, approversText: v })} description="MVP sem login: vale o nome informado em “Seu nome (auditoria)”." />
      </>}
      <div><Button type="submit" variant="primary" isDisabled={save.isPending}>Salvar regras</Button></div>
      {save.isSuccess && <div className={s.alert.ok}>Regras salvas.</div>}
      <ErrorBox error={save.error ?? wf.error} />
    </form>
  );
}

/* ------------------------------------------------------------------ fragmentos */

export function Fragments() {
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ['fragments'], queryFn: () => api<{ items: Fragment[] }>('/content/fragment') });
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const create = useMutation({
    mutationFn: () => api('/content/fragment', { method: 'POST', body: { code, name, attributes: { placement: { slot: 'none' } } } }),
    onSuccess: () => { setCode(''); setName(''); void qc.invalidateQueries({ queryKey: ['fragments'] }); },
  });
  const remove = useMutation({ mutationFn: (id: string) => api(`/content/fragment/${id}`, { method: 'DELETE' }), onSuccess: () => qc.invalidateQueries({ queryKey: ['fragments'] }) });
  const SLOT: Record<string, string> = { header: 'Cabeçalho', footer: 'Rodapé', none: 'Inserido por bloco' };
  return (
    <>
      <PageHead title="Fragmentos" />
      <p className={s.muted}>Trechos reaproveitados em várias páginas: cabeçalho, rodapé, avisos. Editados no mesmo editor e com o mesmo fluxo de versões das páginas.</p>
      <ErrorBox error={list.error ?? remove.error} />
      <Table>
        <TableHeader><Tr><Th>Nome</Th><Th>Código</Th><Th>Posição</Th><Th>Publicado</Th><Th>Rascunho</Th><Th /></Tr></TableHeader>
        <TableBody>{(list.data?.items ?? []).map((f) => (
          <Tr key={f.id}>
            <Td><Link to="/editor/$kind/$itemId" params={{ kind: 'fragment', itemId: f.id }}>{f.name}</Link></Td>
            <Td><code>{f.code}</code></Td>
            <Td>{SLOT[f.attributes?.placement?.slot ?? 'none']}{f.attributes?.placement?.scope === 'PREFIX' ? ` · ${(f.attributes.placement.prefixes ?? []).join(', ')}` : ''}</Td>
            <Td>{f.publishedVersion ? <Badge tone="ok">v{f.publishedVersion.versionNumber}</Badge> : <Badge>não</Badge>}</Td>
            <Td>{f.draftVersion ? <Badge tone={statusTone('DRAFT')}>{f.draftVersion.status} v{f.draftVersion.versionNumber}</Badge> : '—'}</Td>
            <Td><Button variant="ghost" onPress={() => { ask(`Excluir o fragmento ${f.name}?`, () => remove.mutate(f.id)); }}>Excluir</Button></Td>
          </Tr>
        ))}</TableBody>
      </Table>
      <form className={s.card} onSubmit={(e) => { e.preventDefault(); create.mutate(); }}>
        <h2>Novo fragmento</h2>
        <div className={s.grid}>
          <Field label="Nome" value={name} onChange={(v) => { setName(v); if (!code) setCode(v.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')); }} isRequired />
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
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ['redirects'], queryFn: () => api<{ items: Redirect[] }>('/redirects') });
  const pages = useQuery({ queryKey: ['pages'], queryFn: () => api<{ items: { id: string; routes: { fullPath: string; isPattern: boolean }[] }[] }>('/pages') });
  const [form, setForm] = useState<typeof EMPTY & { id?: string }>(EMPTY);
  const [testUrl, setTestUrl] = useState('/');
  const save = useMutation({
    mutationFn: () => api(form.id ? `/redirects/${form.id}` : '/redirects', { method: form.id ? 'PUT' : 'POST', body: form }),
    onSuccess: () => { setForm(EMPTY); void qc.invalidateQueries({ queryKey: ['redirects'] }); },
  });
  const remove = useMutation({ mutationFn: (id: string) => api(`/redirects/${id}`, { method: 'DELETE' }), onSuccess: () => qc.invalidateQueries({ queryKey: ['redirects'] }) });
  const test = useMutation({ mutationFn: () => api<{ outcome: string; location: string; statusCode: number; chain: string[] }>('/redirects/test', { method: 'POST', body: { url: testUrl } }) });
  const pageOptions = (pages.data?.items ?? []).filter((p) => p.routes[0] && !p.routes[0].isPattern).map((p) => ({ value: p.id, label: p.routes[0].fullPath }));
  const OUTCOME: Record<string, string> = { PAGE: 'Abre uma página', REDIRECT: 'Redireciona', GONE: 'Removido (410)', NOT_FOUND: 'Não encontrado (404)' };
  return (
    <>
      <PageHead title="Redirects" />
      <form className={s.card} onSubmit={(e) => { e.preventDefault(); test.mutate(); }}>
        <h2>Testar um endereço</h2>
        <div className={s.rowEnd}>
          <div style={{ flex: 1 }}><Field label="Caminho ou URL" value={testUrl} onChange={setTestUrl} /></div>
          <Button type="submit">Testar</Button>
        </div>
        {test.data && <div className={test.data.outcome === 'NOT_FOUND' ? s.alert.error : s.alert.ok}>
          {OUTCOME[test.data.outcome] ?? test.data.outcome} · {test.data.statusCode} {test.data.location}
          {test.data.chain.length > 0 && <ul>{test.data.chain.map((c, i) => <li key={i}>{c}</li>)}</ul>}
        </div>}
        <ErrorBox error={test.error} />
      </form>
      <form className={s.card} onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <h2>{form.id ? 'Editar redirect' : 'Novo redirect'}</h2>
        <div className={s.grid}>
          <Field label={form.matchType === 'REGEX' ? 'Expressão regular' : 'De (caminho)'} value={form.sourcePath} onChange={(v) => setForm({ ...form, sourcePath: v })} isRequired
            description={form.matchType === 'REGEX' ? 'Ex.: ^/noticias/(\\d+)$ — use $1 no destino' : 'Ex.: /promocao'} />
          <SelectField label="Tipo" value={form.matchType} onChange={(v) => setForm({ ...form, matchType: v })}
            options={[{ value: 'EXACT', label: 'Exato' }, { value: 'PREFIX', label: 'Prefixo (e tudo abaixo)' }, { value: 'REGEX', label: 'Expressão regular' }]} />
          <SelectField label="Destino" value={form.targetKind} onChange={(v) => setForm({ ...form, targetKind: v, statusCode: v === 'GONE' ? 410 : form.statusCode === 410 ? 301 : form.statusCode })}
            options={[{ value: 'URL', label: 'Caminho ou URL' }, { value: 'PAGE', label: 'Página do site' }, { value: 'GONE', label: 'Removido (410)' }]} />
          {form.targetKind === 'URL' && <Field label="Para" value={form.targetUrl} onChange={(v) => setForm({ ...form, targetUrl: v })} isRequired />}
          {form.targetKind === 'PAGE' && <SelectField label="Página" value={form.targetPageId} onChange={(v) => setForm({ ...form, targetPageId: v })}
            options={[{ value: '', label: '— escolha —' }, ...pageOptions]} description="Segue a página se ela mudar de endereço" />}
          {form.targetKind !== 'GONE' && <SelectField label="Código" value={String(form.statusCode)} onChange={(v) => setForm({ ...form, statusCode: Number(v) })}
            options={[{ value: '301', label: '301 · permanente' }, { value: '302', label: '302 · temporário' }, { value: '307', label: '307 · temporário (mantém método)' }, { value: '308', label: '308 · permanente (mantém método)' }]} />}
          <Field label="Prioridade (regex: menor primeiro)" type="number" value={String(form.priority)} onChange={(v) => setForm({ ...form, priority: Number(v) || 100 })} />
        </div>
        <div className={s.row}>
          <Check isSelected={form.preserveQuery} onChange={(v) => setForm({ ...form, preserveQuery: v })}>Manter parâmetros da URL (?utm…)</Check>
          <Check isSelected={form.active} onChange={(v) => setForm({ ...form, active: v })}>Ativo</Check>
        </div>
        <div className={s.row}>
          <Button type="submit" variant="primary" isDisabled={!form.sourcePath || save.isPending}>{form.id ? 'Salvar' : 'Criar'}</Button>
          {form.id && <Button variant="ghost" onPress={() => setForm(EMPTY)}>Cancelar edição</Button>}
        </div>
        <ErrorBox error={save.error} />
      </form>
      <ErrorBox error={list.error ?? remove.error} />
      <Table>
        <TableHeader><Tr><Th>De</Th><Th>Para</Th><Th>Código</Th><Th>Acessos</Th><Th /></Tr></TableHeader>
        <TableBody>{(list.data?.items ?? []).map((r) => (
          <Tr key={r.id} style={r.active ? undefined : { opacity: 0.5 }}>
            <Td><code>{r.sourcePath}</code> <span className={s.help}>{r.matchType.toLowerCase()}</span></Td>
            <Td>{r.targetKind === 'GONE' ? 'removido' : r.targetKind === 'PAGE' ? `página ${pageOptions.find((p) => p.value === r.targetPageId)?.label ?? '(excluída)'}` : r.targetUrl}</Td>
            <Td>{r.statusCode}</Td>
            <Td>{r.hitCount}</Td>
            <Td><div className={s.row}>
              <Button variant="ghost" onPress={() => setForm({ ...EMPTY, ...r })}>Editar</Button>
              <Button variant="ghost" onPress={() => { ask(`Excluir o redirect de ${r.sourcePath}?`, () => remove.mutate(r.id)); }}>Excluir</Button>
            </div></Td>
          </Tr>
        ))}</TableBody>
      </Table>
    </>
  );
}
