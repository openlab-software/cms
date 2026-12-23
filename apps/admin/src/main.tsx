// Ordem do CSS: tokens, biblioteca e só então os estilos do app (importados pelos componentes).
import '@fontsource-variable/geist-mono';
import { theme } from './ui/theme.css';
import '@openlab-ui/react/styles.css';
import { Button as IconButton, OpenLabUIProvider } from '@openlab-ui/react';
import {
  ArrowRightLeft, BadgeCheck, Database, FileText, Image, LayoutDashboard, Mail, Menu, Plug, Puzzle, Rows3, Store as StoreIcon, type LucideIcon,
} from 'lucide-react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRootRoute, createRoute, createRouter, Link, Outlet, RouterProvider, useRouterState } from '@tanstack/react-router';
import React, { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { actorName, api, setSiteId } from './lib/api';
import { Collections, Connections } from './screens/Data';
import { Dashboard } from './screens/Dashboard';
import { Media, Newsletter } from './screens/Media';
import { Editor } from './editor/Editor';
import { Fragments, Redirects, Reviews } from './screens/Editorial';
import { Pages } from './screens/Pages';
import { Installed, Store, StorePlugin } from './screens/Plugins';
import { ConfirmHost, Field, s } from './ui/components';

const qc = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } });

const NAV: [string, [string, string, LucideIcon][]][] = [
  ['Conteúdo', [['/', 'Painel', LayoutDashboard], ['/paginas', 'Páginas', FileText], ['/fragmentos', 'Fragmentos', Rows3], ['/midia', 'Mídia', Image]]],
  ['Publicação', [['/revisoes', 'Revisões', BadgeCheck], ['/redirects', 'Redirects', ArrowRightLeft], ['/newsletter', 'Newsletter', Mail]]],
  ['Dados', [['/colecoes', 'Coleções', Database], ['/conexoes', 'Conexões', Plug]]],
  ['Plugins', [['/loja', 'Loja', StoreIcon], ['/plugins', 'Instalados', Puzzle]]],
];

const Brand = () => <><img src="/favicon.svg" alt="" width={24} height={24} /><span>Open<b>Lab</b> CMS</span></>;

function Shell() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [actor, setActor] = useState(actorName());
  const fullScreen = useRouterState({ select: (r) => r.location.pathname.startsWith('/editor/') });
  useEffect(() => {
    api<{ id: string }>('/site').then((site) => { setSiteId(site.id); setReady(true); }).catch((e: Error) => setError(e.message));
  }, []);
  // O editor ocupa a janela inteira: sem menu lateral nem faixa de aviso.
  if (fullScreen) {
    return (
      <>
        {ready ? <Outlet /> : (
          <main className={s.main}>
            {error ? <><div role="alert" className={s.alert.error}>Não foi possível falar com o BFF: {error}</div><div><Link to="/" className={s.btn.secondary}>Ir para o painel</Link></div></> : <p>Carregando…</p>}
          </main>
        )}
        <ConfirmHost />
      </>
    );
  }
  return (
    <div className={s.shell}>
      {menu && <button className={s.scrim} aria-label="Fechar menu" onClick={() => setMenu(false)} />}
      <nav className={s.side} data-open={menu} aria-label="Menu principal">
        <div className={s.brand}><Brand /></div>
        <div className={s.nav}>
          {NAV.map(([group, items]) => (
            <div key={group} role="group" aria-label={group}>
              <div className={s.navGroup}>{group}</div>
              {items.map(([to, label, Icon]) => (
                <Link key={to} to={to} className={s.navLink} activeOptions={{ exact: to === '/' }} onClick={() => setMenu(false)}><Icon size={16} aria-hidden />{label}</Link>
              ))}
            </div>
          ))}
        </div>
        <div className={s.sideFoot}>
          <Field label="Seu nome (auditoria)" value={actor} onChange={(v) => { setActor(v); localStorage.setItem('cms_actor', v); }} />
        </div>
      </nav>
      <div className={s.content}>
        <div className={s.menuBar}>
          <IconButton variant="outline" size="icon" aria-label="Abrir menu" aria-expanded={menu} onClick={() => setMenu(true)}><Menu /></IconButton><Brand />
        </div>
        <div className={s.banner} role="note">MVP sem autenticação: não exponha este painel nem o BFF na internet.</div>
        <main className={s.main}>
          {error ? <div role="alert" className={s.alert.error}>Não foi possível falar com o BFF: {error}</div> : ready ? <Outlet /> : <p>Carregando…</p>}
        </main>
      </div>
      <ConfirmHost />
    </div>
  );
}

const root = createRootRoute({ component: Shell });
const route = <P extends string>(path: P, component: () => React.ReactNode) => createRoute({ getParentRoute: () => root, path, component });
const router = createRouter({
  routeTree: root.addChildren([
    route('/', Dashboard), route('/paginas', Pages), route('/editor/$kind/$itemId', Editor), route('/fragmentos', Fragments), route('/revisoes', Reviews), route('/redirects', Redirects), route('/loja', Store),
    route('/loja/$pluginId', StorePlugin), route('/plugins', Installed), route('/colecoes', Collections), route('/conexoes', Connections),
    route('/midia', Media), route('/newsletter', Newsletter),
  ]),
});
declare module '@tanstack/react-router' { interface Register { router: typeof router } }

document.documentElement.classList.add(theme);
createRoot(document.getElementById('root')!).render(
  <StrictMode><OpenLabUIProvider><QueryClientProvider client={qc}><RouterProvider router={router} /></QueryClientProvider></OpenLabUIProvider></StrictMode>,
);
