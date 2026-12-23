import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { api, type Page } from '@/lib/api';
import { pageName, siteUrl, usePages } from '@/lib/content';
import { slugify } from '@/lib/text';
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
import { AddressField } from '@/ui/pickers';

export function Pages() {
  const queryClient = useQueryClient();
  const nav = useNavigate();
  const pages = usePages();
  const [title, setTitle] = useState('');
  const [parent, setParent] = useState('');
  // enquanto ninguém mexe, o endereço acompanha o título
  const [typedLeaf, setTypedLeaf] = useState<string | null>(null);
  const leaf = typedLeaf ?? slugify(title);
  const create = useMutation({
    mutationFn: () =>
      api<Page>('/pages', {
        method: 'POST',
        body: {
          title,
          slug: `${parent}/${leaf}`,
          parentPageId: pages.data?.items.find(
            (page) => parent && page.routes[0]?.fullPath === parent,
          )?.id,
          pageType: 'INSTITUTIONAL',
        },
      }),
    onSuccess: (page) => {
      queryClient.invalidateQueries({ queryKey: ['pages'] });
      void nav({
        to: '/editor/$kind/$itemId',
        params: { kind: 'page', itemId: page.id },
      });
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/pages/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['pages'] }),
  });
  return (
    <>
      <PageHead title="Páginas" />
      <form
        className={styles.card}
        onSubmit={(event) => {
          event.preventDefault();
          create.mutate();
        }}
      >
        <h2>Nova página</h2>
        <div className={styles.grid}>
          <Field
            label="Título"
            value={title}
            onChange={setTitle}
            isRequired
            placeholder="Sobre nós"
          />
          <AddressField
            parent={parent}
            leaf={leaf}
            onParent={setParent}
            onLeaf={(next) => setTypedLeaf(next || null)}
          />
        </div>
        <div className={styles.row}>
          <Button
            type="submit"
            variant="primary"
            isDisabled={!title.trim() || !leaf || create.isPending}
          >
            Criar e editar
          </Button>
        </div>
        <ErrorBox error={create.error} />
      </form>
      <ErrorBox error={pages.error ?? remove.error} />
      <Table>
        <TableHeader>
          <Tr>
            <Th>Página</Th>
            <Th>Publicada</Th>
            <Th>Rascunho</Th>
            <Th />
          </Tr>
        </TableHeader>
        <TableBody>
          {(pages.data?.items ?? []).map((page) => {
            const route = page.routes[0];
            return (
              <Tr key={page.id}>
                <Td>
                  <Link
                    to="/editor/$kind/$itemId"
                    params={{ kind: 'page', itemId: page.id }}
                  >
                    {pageName(page)}
                  </Link>
                  {route && <div className={styles.help}>{route.fullPath}</div>}
                </Td>
                <Td>
                  {page.publishedVersion ? (
                    <Badge tone="ok">v{page.publishedVersion.versionNumber}</Badge>
                  ) : (
                    <Badge>não</Badge>
                  )}
                </Td>
                <Td>
                  {page.draftVersion ? (
                    <Badge tone={statusTone(page.draftVersion.status)}>
                      {page.draftVersion.status.replace('_', ' ').toLowerCase()} v
                      {page.draftVersion.versionNumber}
                    </Badge>
                  ) : (
                    '—'
                  )}
                </Td>
                <Td>
                  <div className={styles.row}>
                    {page.publishedVersion && route && !route.isPattern && (
                      <a
                        className={styles.button.ghost}
                        href={siteUrl() + route.fullPath}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Ver ↗
                      </a>
                    )}
                    <Button
                      variant="ghost"
                      onPress={() => {
                        ask(`Excluir ${pageName(page)}?`, () => remove.mutate(page.id));
                      }}
                    >
                      Excluir
                    </Button>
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
