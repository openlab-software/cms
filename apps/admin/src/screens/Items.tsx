import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from '@tanstack/react-router';
import { useState } from 'react';
import type {
  AdminItem,
  CollectionAdmin,
  FormSection,
  ItemsProps,
} from '@cms/plugin-sdk/admin';
import { api, type Collection, type JsonSchema } from '@/lib/api';
import { siteUrl } from '@/lib/content';
import { isEditable, useCollections } from '@/lib/plugins';
import { can } from '@/lib/session';
import {
  ask,
  Badge,
  Button,
  ErrorBox,
  Field,
  PageHead,
  styles,
  Table,
  TableBody,
  TableHeader,
  Td,
  Th,
  Tr,
} from '@/ui/components';
import { SchemaForm } from '@/ui/SchemaForm';
import * as css from './plugins.css';

interface Draft {
  id?: string;
  slug: string;
  status: string;
  data: Record<string, unknown>;
}

const PAGE_SIZE = 50;
const MAXIMUM = 100;
const NEW = 'novo';
const isLive = (status?: string) => status === 'PUBLISHED';
const canOpen = (item: AdminItem) => can(isLive(item.status) ? 'PUBLISHER' : 'EDITOR');

/** Coleção sem plugin, criada pela API: tabela e formulário padrão. */
export function CollectionItems() {
  const { collectionId } = useParams({ strict: false });
  const [itemId, setItemId] = useState<string>();
  const collection = (useCollections().data ?? [])
    .filter(isEditable)
    .find(({ id }) => id === collectionId);
  if (!collection) return <PageHead title="Coleção" />;
  return (
    <>
      <PageHead title={collection.name} />
      <CollectionWork collection={collection} itemId={itemId} onItem={setItemId} />
    </>
  );
}

/**
 * Os cadastros de uma coleção: a lista e, com um item aberto, o formulário. O plugin
 * desenha os dois (`admin`); buscar, salvar, publicar e excluir são daqui.
 */
export function CollectionWork({
  collection,
  admin,
  itemId,
  onItem,
}: {
  collection: Collection;
  admin?: CollectionAdmin;
  itemId?: string;
  onItem: (id?: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const items = useQuery({
    queryKey: ['items', collection.id, search, limit],
    queryFn: () =>
      api<{ items: AdminItem[]; total: number }>(
        `/collections/${collection.id}/items?` +
          String(
            new URLSearchParams([
              ['limit', String(limit)],
              ['q', search],
            ]),
          ),
      ),
    placeholderData: (previous) => previous,
  });
  const rows = items.data?.items ?? [];
  const opened = rows.find(({ id }) => id === itemId);
  if (itemId === NEW && can('EDITOR'))
    return (
      <ItemForm
        key={NEW}
        collection={collection}
        admin={admin}
        initial={{ slug: '', status: 'DRAFT', data: {} }}
        onClose={() => onItem()}
      />
    );
  if (opened && canOpen(opened))
    return (
      <ItemForm
        key={opened.id}
        collection={collection}
        admin={admin}
        initial={draftOf(opened)}
        onClose={() => onItem()}
      />
    );
  const List = admin?.List ?? PlainList;
  const add = can('EDITOR') && (
    <Button variant="primary" onPress={() => onItem(NEW)}>
      {admin?.addLabel ?? 'Adicionar'}
    </Button>
  );
  const total = items.data?.total ?? 0;
  if (items.data && rows.length === 0 && !search)
    return (
      <div className={css.empty}>
        <p>{admin?.emptyMessage ?? 'Nada por aqui ainda.'}</p>
        {add}
      </div>
    );
  return (
    <>
      <div className={css.workHead}>
        <div className={css.workSearch}>
          <Field
            label={admin?.searchLabel ?? 'Buscar'}
            type="search"
            value={search}
            onChange={setSearch}
          />
        </div>
        {add}
      </div>
      <ErrorBox error={items.error} />
      {items.isLoading && <p className={styles.muted}>Carregando…</p>}
      {items.data && rows.length === 0 && (
        <p className={styles.muted}>Nada encontrado para “{search}”.</p>
      )}
      {rows.length > 0 && (
        <List
          items={rows}
          onOpen={
            can('EDITOR')
              ? (item) =>
                  canOpen(item)
                    ? onItem(item.id)
                    : ask('Este item está no ar', () => undefined, {
                        action: 'Entendi',
                        detail:
                          'Só quem tem o papel de Publicador muda o que está no ar.',
                        danger: false,
                      })
              : undefined
          }
        />
      )}
      {total > limit && limit < MAXIMUM && (
        <div>
          <Button onPress={() => setLimit(MAXIMUM)}>Mostrar mais</Button>
        </div>
      )}
      {total > MAXIMUM && limit >= MAXIMUM && (
        <p className={styles.muted}>
          Mostrando {rows.length} de {total}. Use a busca para achar os outros.
        </p>
      )}
    </>
  );
}

const PlainList = ({ items, onOpen }: ItemsProps) => (
  <Table>
    <TableHeader>
      <Tr>
        <Th>Título</Th>
        <Th>Situação</Th>
        <Th>Publicado em</Th>
        <Th />
      </Tr>
    </TableHeader>
    <TableBody>
      {items.map((item) => (
        <Tr key={item.id}>
          <Td>{String(item.title ?? item.name ?? item.slug)}</Td>
          <Td>
            <Badge tone={isLive(item.status) ? 'ok' : 'neutral'}>
              {isLive(item.status) ? 'No ar' : 'Rascunho'}
            </Badge>
          </Td>
          <Td>
            {item.publishedAt
              ? new Date(item.publishedAt).toLocaleDateString('pt-BR')
              : '—'}
          </Td>
          <Td>{onOpen && <Button onPress={() => onOpen(item)}>Editar</Button>}</Td>
        </Tr>
      ))}
    </TableBody>
  </Table>
);

const draftOf = (item: AdminItem): Draft => ({
  id: item.id,
  slug: item.slug ?? '',
  status: item.status,
  data: item,
});

/** Junta ao schema as sugestões do plugin e recolhe os campos que nenhuma seção cita. */
function arrange(schema: JsonSchema, admin?: CollectionAdmin) {
  const properties = Object.fromEntries(
    Object.entries(schema.properties ?? {}).map(([key, property]) => {
      const suggestions = admin?.suggestions?.[key];
      if (!suggestions) return [key, property];
      return [key, { ...property, 'x-ui': { ...property['x-ui'], suggestions } }];
    }),
  );
  const exists = (key: string) => key in properties;
  const sections: FormSection[] = (admin?.sections ?? [])
    .map((section) => ({ ...section, fields: section.fields.filter(exists) }))
    .filter(({ fields }) => fields.length > 0);
  const placed = new Set(sections.flatMap(({ fields }) => fields));
  const others = Object.keys(properties).filter((key) => !placed.has(key));
  if (others.length > 0)
    sections.push({ title: admin ? 'Outros dados' : 'Dados', fields: others });
  return { schema: { ...schema, properties }, sections };
}

function ItemForm({
  collection,
  admin,
  initial,
  onClose,
}: {
  collection: Collection;
  admin?: CollectionAdmin;
  initial: Draft;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState(initial);
  const [isSaved, setIsSaved] = useState(false);
  const [isChanged, setIsChanged] = useState(false);
  const change = (patch: Partial<Draft>) => {
    setIsSaved(false);
    setIsChanged(true);
    setDraft((current) => ({ ...current, ...patch }));
  };
  const path = `/collections/${collection.id}/items`;
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['items'] });
  const save = useMutation({
    mutationFn: (status: string) =>
      api<AdminItem>(draft.id ? `${path}/${draft.id}` : path, {
        method: draft.id ? 'PUT' : 'POST',
        body: { slug: draft.slug, status, data: draft.data },
      }),
    onSuccess: (item) => {
      setDraft(draftOf(item));
      setIsSaved(true);
      setIsChanged(false);
      void refresh();
    },
  });
  const remove = useMutation({
    mutationFn: () => api(`${path}/${draft.id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void refresh();
      onClose();
    },
  });
  const isPublished = isLive(draft.status);
  const address = collection.detailRoutePattern?.replace(/:[^/]+$/, '');
  const isBusy = save.isPending || remove.isPending;
  const { schema, sections } = arrange(collection.itemSchema, admin);
  const leave = () =>
    isChanged
      ? ask('Sair sem salvar?', onClose, {
          action: 'Sair sem salvar',
          detail: 'O que mudou neste cadastro será perdido.',
        })
      : onClose();
  const section = ({ title, hint, fields }: FormSection) => (
    <section key={title} className={css.formSection}>
      <header>
        <h3>{title}</h3>
        {hint && <p>{hint}</p>}
      </header>
      <SchemaForm
        schema={schema}
        only={fields}
        value={draft.data}
        onChange={(data) => change({ data })}
      />
    </section>
  );
  const Preview = admin?.Preview;
  const asides = sections.filter(({ isAside }) => isAside);
  const name = String(draft.data.title ?? '').trim();
  return (
    <>
      <div className={css.workHead}>
        <h2>{draft.id ? name || 'Sem nome' : (admin?.addLabel ?? 'Adicionar')}</h2>
        <div className={styles.row}>
          <Button variant="ghost" onPress={leave}>
            Voltar
          </Button>
          <Button isDisabled={isBusy} onPress={() => save.mutate('DRAFT')}>
            {isPublished ? 'Tirar do ar' : 'Salvar rascunho'}
          </Button>
          {can('PUBLISHER') && (
            <Button
              variant="primary"
              isDisabled={isBusy}
              onPress={() => save.mutate('PUBLISHED')}
            >
              {isPublished ? 'Salvar e atualizar o site' : 'Publicar'}
            </Button>
          )}
        </div>
      </div>
      <ErrorBox error={save.error ?? remove.error} />
      {isSaved && (
        <p role="status" className={styles.alert.ok}>
          {isPublished ? 'Está no ar. ' : 'Rascunho salvo.'}
          {isPublished && address && (
            <a href={siteUrl() + address + draft.slug} target="_blank" rel="noreferrer">
              Ver no site
            </a>
          )}
        </p>
      )}
      <div className={css.form} data-layout={admin?.layout ?? 'stage'}>
        <div className={css.formMain}>
          {sections.filter(({ isAside }) => !isAside).map(section)}
          <section className={css.formSection}>
            <Field
              label="Endereço"
              value={draft.slug}
              prefix={address || undefined}
              description="Vazio, ele é criado a partir do título."
              onChange={(slug) => change({ slug })}
            />
          </section>
        </div>
        {(Preview || asides.length > 0) && (
          <div className={css.formAside}>
            {Preview && (
              <figure className={css.preview}>
                <figcaption>Prévia</figcaption>
                <Preview data={draft.data} />
              </figure>
            )}
            {asides.map(section)}
          </div>
        )}
      </div>
      {draft.id && (
        <div className={styles.quietDanger}>
          <Button
            variant="ghost"
            isDisabled={isBusy}
            onPress={() =>
              ask('Excluir este item?', () => remove.mutate(), {
                action: 'Excluir',
                detail: 'Ele sai do site e do painel.',
              })
            }
          >
            Excluir
          </Button>
        </div>
      )}
    </>
  );
}
