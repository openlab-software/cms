import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { api, type Page } from '../lib/api';
import { ask, Badge, Button, ErrorBox, Field, PageHead, s, statusTone, Table, TableBody, TableHeader, Td, Th, Tr } from '../ui/components';

const siteUrl = () => (import.meta.env.VITE_SITE_URL ?? 'http://localhost:4321').replace(/\/$/, '');

export function Pages() {
  const qc = useQueryClient();
  const nav = useNavigate();
  const pages = useQuery({ queryKey: ['pages'], queryFn: () => api<{ items: Page[] }>('/pages') });
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const create = useMutation({
    mutationFn: () => api<Page>('/pages', { method: 'POST', body: { title, slug, pageType: 'INSTITUTIONAL' } }),
    onSuccess: (p) => { qc.invalidateQueries({ queryKey: ['pages'] }); void nav({ to: '/editor/$kind/$itemId', params: { kind: 'page', itemId: p.id } }); },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/pages/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['pages'] }),
  });
  return (
    <>
      <PageHead title="Páginas" />
      <form className={s.card} onSubmit={(e) => { e.preventDefault(); create.mutate(); }}>
        <h2>Nova página</h2>
        <div className={s.grid}>
          <Field label="Título" value={title} onChange={(v) => { setTitle(v); setSlug(v.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')); }} isRequired />
          <Field label="Endereço" value={slug} onChange={setSlug} description="Ex.: sobre-nos → /sobre-nos. Use :param para rotas como cursos/:slug." />
        </div>
        <div className={s.row}><Button type="submit" variant="primary" isDisabled={!title || create.isPending}>Criar e editar</Button></div>
        <ErrorBox error={create.error} />
      </form>
      <ErrorBox error={pages.error ?? remove.error} />
      <Table>
        <TableHeader><Tr><Th>Endereço</Th><Th>Tipo</Th><Th>Publicada</Th><Th>Rascunho</Th><Th /></Tr></TableHeader>
        <TableBody>
          {(pages.data?.items ?? []).map((p) => {
            const route = p.routes[0];
            return (
              <Tr key={p.id}>
                <Td><Link to="/editor/$kind/$itemId" params={{ kind: 'page', itemId: p.id }}>{route?.fullPath ?? '(sem URL)'}</Link></Td>
                <Td>{p.pageType}</Td>
                <Td>{p.publishedVersion ? <Badge tone="ok">v{p.publishedVersion.versionNumber}</Badge> : <Badge>não</Badge>}</Td>
                <Td>{p.draftVersion ? <Badge tone={statusTone('DRAFT')}>{p.draftVersion.status.replace('_', ' ').toLowerCase()} v{p.draftVersion.versionNumber}</Badge> : '—'}</Td>
                <Td>
                  <div className={s.row}>
                    {p.publishedVersion && route && !route.isPattern && <a className={s.btn.ghost} href={siteUrl() + route.fullPath} target="_blank" rel="noreferrer">Ver ↗</a>}
                    <Button variant="ghost" onPress={() => { ask(`Excluir ${route?.fullPath}?`, () => remove.mutate(p.id)); }}>Excluir</Button>
                  </div>
                </Td>
              </Tr>
            );
          })}
        </TableBody>
      </Table>
    </>
  );
}
