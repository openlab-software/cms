import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { api } from '@/lib/api';
import { can } from '@/lib/session';
import { ErrorBox, PageHead, styles, Table, TableBody, Td, Tr } from '@/ui/components';

interface Overview {
  visitors: number;
  events: Record<string, number>;
  topPages: { path: string; total: number }[];
}

export function Dashboard() {
  const site = useQuery({
    queryKey: ['site'],
    queryFn: () =>
      api<{ name: string; hostnames: string[]; defaultLocale: string }>('/site'),
  });
  const metrics = useQuery({
    queryKey: ['metrics'],
    queryFn: () => api<Overview>('/metrics/overview'),
  });
  const pages = useQuery({
    queryKey: ['pages'],
    queryFn: () => api<{ items: unknown[] }>('/pages'),
  });
  const installations = useQuery({
    queryKey: ['installations'],
    queryFn: () => api<unknown[]>('/plugins/installations'),
    enabled: can('ADMIN'),
  });
  const siteUrl = import.meta.env.VITE_SITE_URL ?? 'http://localhost:4321';
  return (
    <>
      <PageHead title={site.data?.name ?? 'Painel'}>
        <a
          className={styles.button.secondary}
          href={siteUrl}
          target="_blank"
          rel="noreferrer"
        >
          Abrir o site ↗
        </a>
      </PageHead>
      <ErrorBox error={site.error ?? metrics.error} />
      <div className={styles.grid}>
        <div className={styles.card}>
          <span className={styles.muted}>Visitantes (30 dias)</span>
          <strong className={styles.stat}>{metrics.data?.visitors ?? '—'}</strong>
        </div>
        <div className={styles.card}>
          <span className={styles.muted}>Visualizações de página</span>
          <strong className={styles.stat}>{metrics.data?.events?.page_view ?? 0}</strong>
        </div>
        <div className={styles.card}>
          <span className={styles.muted}>Cliques em CTAs</span>
          <strong className={styles.stat}>{metrics.data?.events?.cta_click ?? 0}</strong>
        </div>
        <div className={styles.card}>
          <span className={styles.muted}>
            {can('ADMIN') ? 'Páginas · plugins' : 'Páginas'}
          </span>
          <strong className={styles.stat}>
            {pages.data?.items.length ?? '—'}
            {can('ADMIN') && ` · ${installations.data?.length ?? '—'}`}
          </strong>
        </div>
      </div>
      <div className={styles.card}>
        <h2>Páginas mais vistas</h2>
        {(metrics.data?.topPages ?? []).length === 0 ? (
          <span className={styles.muted}>
            Sem visitas ainda. Abra o site para gerar as primeiras.
          </span>
        ) : (
          <Table>
            <TableBody>
              {metrics.data!.topPages.map((topPage) => (
                <Tr key={topPage.path}>
                  <Td>{topPage.path}</Td>
                  <Td>{topPage.total}</Td>
                </Tr>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
      {installations.data?.length === 0 && (
        <div className={styles.alert.info}>
          Nenhum plugin instalado. <Link to="/plugins">Escolha um</Link> para ganhar blog,
          loja, reservas e outras páginas prontas.
        </div>
      )}
    </>
  );
}
