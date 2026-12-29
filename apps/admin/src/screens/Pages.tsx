import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  Copy,
  Ellipsis,
  ExternalLink,
  LayoutGrid,
  List,
  Plus,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { create } from 'zustand';
import { STATUS } from '@/editor/Panels';
import { api, type Page } from '@/lib/api';
import { usePersonName } from '@/lib/people';
import { can, canChange } from '@/lib/session';
import { pageName, siteUrl, usePages } from '@/lib/content';
import { fullDate, plain, timeAgo } from '@/lib/text';
import {
  ActionMenu,
  ask,
  Badge,
  Button,
  ErrorBox,
  Field,
  PageHead,
  Segmented,
  SelectField,
  styles,
  statusTone,
  Table,
  TableBody,
  TableHeader,
  Td,
  Th,
  Tr,
} from '@/ui/components';
import { ChoiceField } from '@/ui/fields';
import { PagePreview } from './PagePreview';
import * as css from './pages.css';

type Filter = 'ALL' | 'LIVE' | 'OFFLINE' | 'DRAFT' | 'REVIEW' | 'SCHEDULED';
type Order = 'RECENT' | 'TITLE' | 'ADDRESS';
type View = 'gallery' | 'list';

const draftIs = (page: Page, ...statuses: string[]) =>
  !!page.draftVersion && statuses.includes(page.draftVersion.status);
const FILTERS: Record<Filter, { label: string; test: (page: Page) => boolean }> = {
  ALL: { label: 'Todas', test: () => true },
  LIVE: { label: 'No ar', test: (page) => !!page.publishedVersion },
  OFFLINE: { label: 'Fora do ar', test: (page) => !page.publishedVersion },
  DRAFT: { label: 'Com rascunho', test: (page) => draftIs(page, 'DRAFT') },
  REVIEW: { label: 'Em revisão', test: (page) => draftIs(page, 'IN_REVIEW', 'APPROVED') },
  SCHEDULED: { label: 'Agendadas', test: (page) => draftIs(page, 'SCHEDULED') },
};
const addressOf = (page: Page) => page.routes[0]?.fullPath ?? '';
/** O último fato conhecido da página: a criação do rascunho ou a publicação. */
const changedAt = (page: Page) =>
  [page.draftVersion?.createdAt, page.publishedVersion?.publishedAt]
    .filter((date) => date != null)
    .sort()
    .at(-1) ?? '';
const ORDERS: Record<Order, (left: Page, right: Page) => number> = {
  RECENT: (left, right) => changedAt(right).localeCompare(changedAt(left)),
  TITLE: (left, right) => pageName(left).localeCompare(pageName(right), 'pt-BR'),
  ADDRESS: (left, right) => addressOf(left).localeCompare(addressOf(right), 'pt-BR'),
};

/** A métrica só traz as dez páginas mais vistas: sem número não quer dizer zero. */
const visitsText = (total?: number) =>
  total === undefined
    ? ''
    : `${total.toLocaleString('pt-BR')} ${total === 1 ? 'visita' : 'visitas'} em 30 dias`;

const VIEW_KEY = 'cms_pages_view';
/** Fora do componente: ao voltar do editor, a busca e os filtros continuam iguais. */
const useListing = create<{ query: string; filter: Filter; order: Order; view: View }>(
  () => ({
    query: '',
    filter: 'ALL',
    order: 'RECENT',
    view: localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'gallery',
  }),
);
const setListing = useListing.setState;

export function Pages() {
  const queryClient = useQueryClient();
  const pages = usePages();
  const { query, filter, order, view } = useListing();
  const [notice, setNotice] = useState('');
  const metrics = useQuery({
    queryKey: ['metrics'],
    queryFn: () =>
      api<{ topPages: { path: string; total: number }[] }>('/metrics/overview'),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/pages/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['pages'] }),
  });

  const all = pages.data?.items ?? [];
  const wanted = plain(query.trim());
  const found = all.filter((page) =>
    plain(`${pageName(page)} ${addressOf(page)}`).includes(wanted),
  );
  const shown = found.filter(FILTERS[filter].test).sort(ORDERS[order]);
  const filters = (Object.keys(FILTERS) as Filter[])
    .map((key) => ({ key, total: found.filter(FILTERS[key].test).length }))
    // revisão e agendamento só ocupam espaço quando há algo neles
    .filter(
      ({ key, total }) =>
        total > 0 || key === filter || !['REVIEW', 'SCHEDULED'].includes(key),
    );

  const viewsOf = (page: Page) =>
    metrics.data?.topPages.find((top) => top.path === addressOf(page))?.total;
  const copyAddress = async (page: Page) => {
    const address = siteUrl() + addressOf(page);
    try {
      await navigator.clipboard.writeText(address);
      setNotice(`Endereço copiado: ${address}`);
    } catch {
      setNotice(`O navegador não deixou copiar. O endereço é ${address}`);
    }
  };
  const actionsFor = (page: Page) => (
    <PageActions
      page={page}
      onCopy={() => void copyAddress(page)}
      onRemove={() =>
        ask(`Excluir ${pageName(page)}?`, () => remove.mutate(page.id), {
          detail: page.publishedVersion
            ? `Ela sai do ar, e o endereço ${addressOf(page)} deixa de abrir.`
            : 'Ela ainda não está no ar. O rascunho será perdido.',
        })
      }
    />
  );

  return (
    <>
      <PageHead title="Páginas">
        {can('EDITOR') && (
          <Link to="/paginas/nova" className={styles.button.primary}>
            <Plus size={16} aria-hidden />
            Nova página
          </Link>
        )}
      </PageHead>
      <ErrorBox error={pages.error ?? remove.error} />
      {pages.isLoading && <Loading />}
      {pages.data && all.length === 0 && (
        <div className={css.empty}>
          <h2>Seu site ainda não tem páginas</h2>
          <p>
            Crie a primeira, monte com blocos no editor e publique quando estiver pronta.
          </p>
          {can('EDITOR') && (
            <Link to="/paginas/nova" className={styles.button.primary}>
              Criar a primeira página
            </Link>
          )}
        </div>
      )}
      {all.length > 0 && (
        <>
          <div className={css.toolbar}>
            <div className={css.toolbarSearch}>
              <Field
                label="Buscar"
                type="search"
                value={query}
                onChange={(next) => setListing({ query: next })}
                placeholder="Título ou endereço"
              />
            </div>
            <SelectField
              label="Ordenar por"
              value={order}
              onChange={(next) => setListing({ order: next as Order })}
              options={[
                { value: 'RECENT', label: 'Mais recentes' },
                { value: 'TITLE', label: 'Título' },
                { value: 'ADDRESS', label: 'Endereço' },
              ]}
            />
            <div className={css.viewSwitch}>
              <Segmented
                label="Forma de ver"
                value={view}
                onChange={(next) => {
                  localStorage.setItem(VIEW_KEY, next);
                  setListing({ view: next });
                }}
                items={[
                  { value: 'gallery', label: 'Galeria', icon: LayoutGrid },
                  { value: 'list', label: 'Lista', icon: List },
                ]}
              />
            </div>
          </div>
          <ChoiceField
            label="Situação"
            value={filter}
            onChange={(next) => setListing({ filter: next as Filter })}
            options={filters.map(({ key, total }) => ({
              value: key,
              label: `${FILTERS[key].label} (${total})`,
            }))}
          />
          <div className={css.summary}>
            <span className={styles.help} role="status">
              {notice || (shown.length === 1 ? '1 página' : `${shown.length} páginas`)}
            </span>
            <span className={styles.help}>
              A prévia mostra a versão mais nova, com o rascunho se houver.
            </span>
          </div>
          {shown.length === 0 ? (
            <div className={css.empty}>
              <p>Nenhuma página com essa busca e situação.</p>
              <Button onPress={() => setListing({ query: '', filter: 'ALL' })}>
                Mostrar todas
              </Button>
            </div>
          ) : view === 'gallery' ? (
            <ul className={css.gallery}>
              {shown.map((page) => (
                <li key={page.id} className={css.item}>
                  <PagePreview page={page} />
                  <div className={css.itemBody}>
                    <PageTitle page={page} />
                    <Situation page={page} />
                    <LastChange page={page} />
                  </div>
                  <div className={css.itemFoot}>
                    <span className={styles.help}>{visitsText(viewsOf(page))}</span>
                    {actionsFor(page)}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <Table>
              <TableHeader>
                <Tr>
                  <Th>Página</Th>
                  <Th>Situação</Th>
                  <Th>Última mudança</Th>
                  <Th>Visitas (30 dias)</Th>
                  <Th>
                    <span className={styles.srOnly}>Ações</span>
                  </Th>
                </Tr>
              </TableHeader>
              <TableBody>
                {shown.map((page) => (
                  <Tr key={page.id}>
                    <Td>
                      <div className={css.listPage}>
                        <PagePreview page={page} />
                        <PageTitle page={page} />
                      </div>
                    </Td>
                    <Td>
                      <Situation page={page} />
                    </Td>
                    <Td>
                      <LastChange page={page} />
                    </Td>
                    <Td>{viewsOf(page)?.toLocaleString('pt-BR')}</Td>
                    <Td>{actionsFor(page)}</Td>
                  </Tr>
                ))}
              </TableBody>
            </Table>
          )}
        </>
      )}
    </>
  );
}

function PageTitle({ page }: { page: Page }) {
  return (
    <div>
      <Link
        to="/editor/$kind/$itemId"
        params={{ kind: 'page', itemId: page.id }}
        className={css.openPage}
        data-open-page
      >
        {pageName(page)}
      </Link>
      <div className={css.address}>{addressOf(page) || 'Sem endereço'}</div>
      {page.routes[0]?.isPattern && (
        <div className={styles.help}>Modelo: abre uma página para cada item</div>
      )}
    </div>
  );
}

function Situation({ page: { publishedVersion, draftVersion } }: { page: Page }) {
  return (
    <div className={styles.row}>
      {publishedVersion ? (
        <Badge tone="ok">No ar v{publishedVersion.versionNumber}</Badge>
      ) : (
        <Badge>Fora do ar</Badge>
      )}
      {draftVersion && (
        <Badge tone={statusTone(draftVersion.status)}>
          {STATUS[draftVersion.status] ?? draftVersion.status} v
          {draftVersion.versionNumber}
        </Badge>
      )}
    </div>
  );
}

function LastChange({ page: { publishedVersion, draftVersion } }: { page: Page }) {
  const nameOf = usePersonName();
  const facts: { text: string; date: string }[] = [];
  if (draftVersion?.status === 'SCHEDULED' && draftVersion.publishAt)
    facts.push({
      text: `Vai ao ar em ${fullDate(draftVersion.publishAt)}`,
      date: draftVersion.publishAt,
    });
  else if (draftVersion?.createdAt)
    facts.push({
      text:
        `Rascunho criado ${timeAgo(draftVersion.createdAt)}` +
        (draftVersion.createdBy ? ` por ${nameOf(draftVersion.createdBy)}` : ''),
      date: draftVersion.createdAt,
    });
  if (publishedVersion?.publishedAt)
    facts.push({
      text: `Publicada ${timeAgo(publishedVersion.publishedAt)}`,
      date: publishedVersion.publishedAt,
    });
  return (
    <div>
      {facts.map(({ text, date }) => (
        <div key={text} className={styles.help}>
          <time dateTime={date} title={fullDate(date)}>
            {text}
          </time>
        </div>
      ))}
    </div>
  );
}

function PageActions({
  page,
  onCopy,
  onRemove,
}: {
  page: Page;
  onCopy: () => void;
  onRemove: () => void;
}) {
  const hasAddress = !!page.routes[0] && !page.routes[0].isPattern;
  return (
    <div className={css.actions}>
      {page.publishedVersion && hasAddress && (
        <a
          className={css.siteLink}
          href={siteUrl() + addressOf(page)}
          target="_blank"
          rel="noreferrer"
          aria-label={`Ver ${pageName(page)} no site`}
        >
          Ver no site
          <ExternalLink size={14} aria-hidden />
        </a>
      )}
      <ActionMenu
        label={`Mais ações de ${pageName(page)}`}
        trigger={<Ellipsis aria-hidden />}
        items={[
          {
            label: 'Copiar endereço',
            icon: Copy,
            onSelect: onCopy,
            isDisabled: !hasAddress,
          },
          ...(canChange(page)
            ? [
                'separator' as const,
                { label: 'Excluir', icon: Trash2, onSelect: onRemove, danger: true },
              ]
            : []),
        ]}
      />
    </div>
  );
}

const Loading = () => (
  <div role="status" aria-label="Carregando páginas" className={css.gallery}>
    {[0, 1, 2].map((key) => (
      <div key={key} className={css.item}>
        <div className={css.preview}>
          <div className={css.skeleton} />
        </div>
        <div className={css.itemBody} style={{ minHeight: 128 }} />
      </div>
    ))}
  </div>
);
