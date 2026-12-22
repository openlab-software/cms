import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { api } from '../lib/api';
import { ErrorBox, PageHead, s, Table, TableBody, Td, Tr } from '../ui/components';

interface Overview { visitors: number; events: Record<string, number>; topPages: { path: string; n: number }[] }

export function Dashboard() {
  const site = useQuery({ queryKey: ['site'], queryFn: () => api<{ name: string; hostnames: string[]; defaultLocale: string }>('/site') });
  const m = useQuery({ queryKey: ['metrics'], queryFn: () => api<Overview>('/metrics/overview') });
  const pages = useQuery({ queryKey: ['pages'], queryFn: () => api<{ items: unknown[] }>('/pages') });
  const inst = useQuery({ queryKey: ['installations'], queryFn: () => api<unknown[]>('/plugins/installations') });
  const siteUrl = import.meta.env.VITE_SITE_URL ?? 'http://localhost:4321';
  return (
    <>
      <PageHead title={site.data?.name ?? 'Painel'}>
        <a className={s.btn.secondary} href={siteUrl} target="_blank" rel="noreferrer">Abrir o site ↗</a>
      </PageHead>
      <ErrorBox error={site.error ?? m.error} />
      <div className={s.grid}>
        <div className={s.card}><span className={s.muted}>Visitantes (30 dias)</span><strong className={s.stat}>{m.data?.visitors ?? '—'}</strong></div>
        <div className={s.card}><span className={s.muted}>Visualizações de página</span><strong className={s.stat}>{m.data?.events?.page_view ?? 0}</strong></div>
        <div className={s.card}><span className={s.muted}>Cliques em CTAs</span><strong className={s.stat}>{m.data?.events?.cta_click ?? 0}</strong></div>
        <div className={s.card}><span className={s.muted}>Páginas · plugins</span><strong className={s.stat}>{pages.data?.items.length ?? '—'} · {inst.data?.length ?? '—'}</strong></div>
      </div>
      <div className={s.card}>
        <h2>Páginas mais vistas</h2>
        {(m.data?.topPages ?? []).length === 0 ? <span className={s.muted}>Sem visitas ainda. Abra o site para gerar as primeiras.</span> : (
          <Table><TableBody>{m.data!.topPages.map((p) => <Tr key={p.path}><Td>{p.path}</Td><Td>{p.n}</Td></Tr>)}</TableBody></Table>
        )}
      </div>
      {inst.data?.length === 0 && (
        <div className={s.alert.info}>Nenhum plugin instalado. Vá à <Link to="/loja">Loja de plugins</Link> e instale “Cursos (API externa)”.</div>
      )}
    </>
  );
}
