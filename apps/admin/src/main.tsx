// Ordem do CSS: tokens, biblioteca e só então os estilos do app (importados pelos
// componentes).
import '@fontsource-variable/geist-mono';
import { theme } from './ui/theme.css';
import '@openlab-ui/react/styles.css';
import { Button as IconButton, OpenLabUIProvider } from '@openlab-ui/react';
import {
  ArrowRightLeft,
  BadgeCheck,
  Database,
  FileText,
  Image,
  LayoutDashboard,
  Mail,
  Menu,
  Palette,
  Plug,
  Puzzle,
  Rows3,
  Store as StoreIcon,
  type LucideIcon,
} from 'lucide-react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  Outlet,
  RouterProvider,
  useRouterState,
} from '@tanstack/react-router';
import React, { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { actorName, api, setSiteId } from './lib/api';
import { Collections, Connections } from './screens/Data';
import { Dashboard } from './screens/Dashboard';
import { Media, Newsletter } from './screens/Media';
import { Editor } from './editor/Editor';
import { Fragments, Redirects, Reviews } from './screens/Editorial';
import { NewPage } from './screens/NewPage';
import { Pages } from './screens/Pages';
import { Themes } from './screens/Themes';
import { ThemeEditor } from './editor/ThemeEditor';
import { Installed, Store, StorePlugin } from './screens/Plugins';
import { ConfirmHost, Field, styles } from './ui/components';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

const NAV: [string, [string, string, LucideIcon][]][] = [
  [
    'Conteúdo',
    [
      ['/', 'Painel', LayoutDashboard],
      ['/paginas', 'Páginas', FileText],
      ['/fragmentos', 'Fragmentos', Rows3],
      ['/midia', 'Mídia', Image],
    ],
  ],
  ['Aparência', [['/temas', 'Temas', Palette]]],
  [
    'Publicação',
    [
      ['/revisoes', 'Revisões', BadgeCheck],
      ['/redirects', 'Redirects', ArrowRightLeft],
      ['/newsletter', 'Newsletter', Mail],
    ],
  ],
  [
    'Dados',
    [
      ['/colecoes', 'Coleções', Database],
      ['/conexoes', 'Conexões', Plug],
    ],
  ],
  [
    'Plugins',
    [
      ['/loja', 'Loja', StoreIcon],
      ['/plugins', 'Instalados', Puzzle],
    ],
  ],
];

const Brand = () => (
  <>
    <img src="/favicon.svg" alt="" width={24} height={24} />
    <span>
      Open<b>Lab</b> CMS
    </span>
  </>
);

function Shell() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [actor, setActor] = useState(actorName());
  const fullScreen = useRouterState({
    select: (routerState) => /^\/(editor|temas)\/./.test(routerState.location.pathname),
  });
  useEffect(() => {
    api<{ id: string }>('/site')
      .then((site) => {
        setSiteId(site.id);
        setReady(true);
      })
      .catch((error: Error) => setError(error.message));
  }, []);
  // O editor de páginas e o de temas ocupam a janela inteira: sem menu lateral nem faixa
  // de aviso.
  if (fullScreen) {
    return (
      <>
        {ready ? (
          <Outlet />
        ) : (
          <main className={styles.main}>
            {error ? (
              <>
                <div role="alert" className={styles.alert.error}>
                  Não foi possível falar com o BFF: {error}
                </div>
                <div>
                  <Link to="/" className={styles.button.secondary}>
                    Ir para o painel
                  </Link>
                </div>
              </>
            ) : (
              <p>Carregando…</p>
            )}
          </main>
        )}
        <ConfirmHost />
      </>
    );
  }
  return (
    <div className={styles.shell}>
      {menu && (
        <button
          className={styles.scrim}
          aria-label="Fechar menu"
          onClick={() => setMenu(false)}
        />
      )}
      <nav className={styles.side} data-open={menu} aria-label="Menu principal">
        <div className={styles.brand}>
          <Brand />
        </div>
        <div className={styles.nav}>
          {NAV.map(([group, items]) => (
            <div key={group} role="group" aria-label={group}>
              <div className={styles.navGroup}>{group}</div>
              {items.map(([to, label, Icon]) => (
                <Link
                  key={to}
                  to={to}
                  className={styles.navLink}
                  activeOptions={{ exact: to === '/' }}
                  onClick={() => setMenu(false)}
                >
                  <Icon size={16} aria-hidden />
                  {label}
                </Link>
              ))}
            </div>
          ))}
        </div>
        <div className={styles.sideFoot}>
          <Field
            label="Seu nome"
            value={actor}
            description="Assina suas edições e revisões."
            onChange={(value) => {
              setActor(value);
              localStorage.setItem('cms_actor', value);
            }}
          />
        </div>
      </nav>
      <div className={styles.content}>
        <div className={styles.menuBar}>
          <IconButton
            variant="outline"
            size="icon"
            aria-label="Abrir menu"
            aria-expanded={menu}
            onClick={() => setMenu(true)}
          >
            <Menu />
          </IconButton>
          <Brand />
        </div>
        <div className={styles.banner} role="note">
          Ainda sem autenticação: não exponha este painel nem o BFF na internet.
        </div>
        <main className={styles.main}>
          {error ? (
            <div role="alert" className={styles.alert.error}>
              Não foi possível falar com o BFF: {error}
            </div>
          ) : ready ? (
            <Outlet />
          ) : (
            <p>Carregando…</p>
          )}
        </main>
      </div>
      <ConfirmHost />
    </div>
  );
}

const root = createRootRoute({ component: Shell });
const route = <Path extends string>(path: Path, component: () => React.ReactNode) =>
  createRoute({ getParentRoute: () => root, path, component });
const router = createRouter({
  routeTree: root.addChildren([
    route('/', Dashboard),
    route('/paginas', Pages),
    route('/paginas/nova', NewPage),
    createRoute({
      getParentRoute: () => root,
      path: '/editor/$kind/$itemId',
      component: Editor,
      // página de onde se abriu o cabeçalho ou o rodapé, para o botão de voltar
      validateSearch: ({ page }: Record<string, unknown>): { page?: string } =>
        typeof page === 'string' ? { page } : {},
    }),
    route('/fragmentos', Fragments),
    route('/revisoes', Reviews),
    route('/redirects', Redirects),
    route('/loja', Store),
    route('/loja/$pluginId', StorePlugin),
    route('/plugins', Installed),
    route('/colecoes', Collections),
    route('/conexoes', Connections),
    route('/temas', Themes),
    route('/temas/$themeId', ThemeEditor),
    route('/midia', Media),
    route('/newsletter', Newsletter),
  ]),
});
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}

document.documentElement.classList.add(...theme);
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <OpenLabUIProvider>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </OpenLabUIProvider>
  </StrictMode>,
);
