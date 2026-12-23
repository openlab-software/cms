import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { api, type Page } from '@/lib/api';
import { ask, Badge, Button, ErrorBox, Field, PageHead, styles, statusTone, Table, TableBody, TableHeader, Td, Th, Tr } from '@/ui/components';

const siteUrl = () => (import.meta.env.VITE_SITE_URL ?? 'http://localhost:4321').replace(/\/$/, '');

export function Pages() {
  const queryClient = useQueryClient();
  const nav = useNavigate();
  const pages = useQuery({ queryKey: ['pages'], queryFn: () => api<{ items: Page[] }>('/pages') });
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const create = useMutation({
    mutationFn: () => api<Page>('/pages', { method: 'POST', body: { title, slug, pageType: 'INSTITUTIONAL' } }),
    onSuccess: (page) => { queryClient.invalidateQueries({ queryKey: ['pages'] }); void nav({ to: '/editor/$kind/$itemId', params: { kind: 'page', itemId: page.id } }); },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/pages/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['pages'] }),
  });
  return (
    <>
      <PageHead title="Páginas" />
      <form className={styles.card} onSubmit={(event) => { event.preventDefault(); create.mutate(); }}>
        <h2>Nova página</h2>
        <div className={styles.grid}>
          <Field label="Título" value={title} onChange={(value) => { setTitle(value); setSlug(value.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')); }} isRequired />
          <Field label="Endereço" value={slug} onChange={setSlug} description="Ex.: sobre-nos → /sobre-nos. Use :param para rotas como cursos/:slug." />
        </div>
        <div className={styles.row}><Button type="submit" variant="primary" isDisabled={!title || create.isPending}>Criar e editar</Button></div>
        <ErrorBox error={create.error} />
      </form>
      <ErrorBox error={pages.error ?? remove.error} />
      <Table>
        <TableHeader><Tr><Th>Endereço</Th><Th>Tipo</Th><Th>Publicada</Th><Th>Rascunho</Th><Th /></Tr></TableHeader>
        <TableBody>
          {(pages.data?.items ?? []).map((page) => {
            const route = page.routes[0];
            return (
              <Tr key={page.id}>
                <Td><Link to="/editor/$kind/$itemId" params={{ kind: 'page', itemId: page.id }}>{route?.fullPath ?? '(sem URL)'}</Link></Td>
                <Td>{page.pageType}</Td>
                <Td>{page.publishedVersion ? <Badge tone="ok">v{page.publishedVersion.versionNumber}</Badge> : <Badge>não</Badge>}</Td>
                <Td>{page.draftVersion ? <Badge tone={statusTone(page.draftVersion.status)}>{page.draftVersion.status.replace('_', ' ').toLowerCase()} v{page.draftVersion.versionNumber}</Badge> : '—'}</Td>
                <Td>
                  <div className={styles.row}>
                    {page.publishedVersion && route && !route.isPattern && <a className={styles.button.ghost} href={siteUrl() + route.fullPath} target="_blank" rel="noreferrer">Ver ↗</a>}
                    <Button variant="ghost" onPress={() => { ask(`Excluir ${route?.fullPath}?`, () => remove.mutate(page.id)); }}>Excluir</Button>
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
