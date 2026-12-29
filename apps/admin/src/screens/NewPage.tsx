import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { api, type Page } from '@/lib/api';
import { pageName, usePages } from '@/lib/content';
import { slugify } from '@/lib/text';
import { Button, ErrorBox, Field, PageHead, styles } from '@/ui/components';
import { AddressField } from '@/ui/pickers';
import { SitePreview } from './PagePreview';
import * as css from './pages.css';

export function NewPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const pages = usePages();
  const [title, setTitle] = useState('');
  const [parent, setParent] = useState('');
  // enquanto ninguém mexe, o endereço acompanha o título
  const [typedLeaf, setTypedLeaf] = useState<string | null>(null);
  const leaf = typedLeaf ?? slugify(title);
  const path = `${parent}/${leaf}`;
  const pageAt = (address: string) =>
    pages.data?.items.find((page) => page.routes[0]?.fullPath === address);
  const taken = leaf ? pageAt(path) : undefined;
  const create = useMutation({
    mutationFn: () =>
      api<Page>('/pages', {
        method: 'POST',
        body: {
          title,
          slug: path,
          parentPageId: parent ? pageAt(parent)?.id : undefined,
          pageType: 'INSTITUTIONAL',
        },
      }),
    onSuccess: (page) => {
      void queryClient.invalidateQueries({ queryKey: ['pages'] });
      void navigate({
        to: '/editor/$kind/$itemId',
        params: { kind: 'page', itemId: page.id },
      });
    },
  });
  return (
    <>
      <Link to="/paginas" className={css.back}>
        <ArrowLeft size={16} aria-hidden />
        Páginas
      </Link>
      <PageHead title="Nova página" />
      <div className={css.newPage}>
        <form
          className={styles.card}
          onSubmit={(event) => {
            event.preventDefault();
            create.mutate();
          }}
        >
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
          {taken && (
            <div role="alert" className={styles.alert.error}>
              A página {pageName(taken)} já usa o endereço {path}. Mude o final do
              endereço.
            </div>
          )}
          <ErrorBox error={create.error} />
          <div className={styles.row}>
            <Button
              type="submit"
              variant="primary"
              isDisabled={!title.trim() || !leaf || !!taken || create.isPending}
            >
              {create.isPending ? 'Criando…' : 'Criar e editar'}
            </Button>
            <Button onPress={() => void navigate({ to: '/paginas' })}>Cancelar</Button>
          </div>
        </form>
        <figure className={css.birth}>
          <div className={css.preview} aria-hidden>
            <SitePreview path={path} tree={EMPTY} />
          </div>
          <figcaption className={styles.help}>
            A página começa vazia, com o cabeçalho e o rodapé que o site usa nesse
            endereço. Ela fica como rascunho e só aparece no site quando você publicar.
          </figcaption>
        </figure>
      </div>
    </>
  );
}

const EMPTY: never[] = [];
