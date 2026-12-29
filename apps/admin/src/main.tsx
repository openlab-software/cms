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
  Ellipsis,
  FileText,
  Image,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Palette,
  Plug,
  Puzzle,
  Rows3,
  Store as StoreIcon,
  Users as UsersIcon,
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
import React, { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  can,
  chooseSite,
  ROLE_INFO,
  signOut,
  useSession,
  type Role,
} from './lib/session';
import { SessionGate } from './SessionGate';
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
import { Users } from './screens/Users';
import { ActionMenu, ConfirmHost, PageHead, SelectField, styles } from './ui/components';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

/** Endereço, nome, ícone e, se não for para todos, o papel mínimo. */
const NAV: [string, [string, string, LucideIcon, Role?][]][] = [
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
      ['/newsletter', 'Newsletter', Mail, 'PUBLISHER'],
    ],
  ],
  [
    'Dados',
    [
      ['/colecoes', 'Coleções', Database],
      ['/conexoes', 'Conexões', Plug, 'ADMIN'],
    ],
  ],
  [
    'Plugins',
    [
      ['/loja', 'Loja', StoreIcon, 'ADMIN'],
      ['/plugins', 'Instalados', Puzzle, 'ADMIN'],
    ],
  ],
  ['Acesso', [['/usuarios', 'Usuários', UsersIcon, 'ADMIN']]],
];

const Brand = () => (
  <>
    <img src="/favicon.svg" alt="" width={24} height={24} />
    <span>
      Open<b>Lab</b> CMS
    </span>
  </>
);

const allowedNav = () =>
  NAV.map(([group, items]) => {
    const allowed = items.filter(([, , , role]) => !role || can(role));
    return [group, allowed] as const;
  }).filter(([, items]) => items.length > 0);

/** Quem está usando, com qual papel, e a troca de site para quem participa de vários. */
function Account() {
  const { session, site } = useSession();
  if (!session || !site) return null;
  return (
    <div className={styles.sideFoot}>
      {session.sites.length > 1 && (
        <SelectField
          label="Site"
          value={site.id}
          onChange={chooseSite}
          options={session.sites.map(({ id, name }) => ({ value: id, label: name }))}
        />
      )}
      <div className={styles.account}>
        <div className={styles.accountName}>
          {session.user.name}
          <div className={styles.help}>{ROLE_INFO[site.role].label}</div>
        </div>
        <ActionMenu
          label="Minha conta"
          trigger={<Ellipsis aria-hidden />}
          items={[
            { label: 'Meu nome e senha', icon: KeyRound, href: session.accountUrl },
            'separator',
            { label: 'Sair', icon: LogOut, onSelect: () => void signOut() },
          ]}
        />
      </div>
    </div>
  );
}

function Shell() {
  const [menu, setMenu] = useState(false);
  const fullScreen = useRouterState({
    select: (routerState) => /^\/(editor|temas)\/./.test(routerState.location.pathname),
  });
  // O editor de páginas e o de temas ocupam a janela inteira, sem menu lateral.
  if (fullScreen)
    return (
      <>
        <Outlet />
        <ConfirmHost />
      </>
    );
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
          {allowedNav().map(([group, items]) => (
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
        <Account />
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
        <main className={styles.main}>
          <Outlet />
        </main>
      </div>
      <ConfirmHost />
    </div>
  );
}

const root = createRootRoute({ component: Shell });
/** Quem chega por um link sem ter o papel vê por que a tela não abre. */
const guarded = (Screen: () => React.ReactNode, role: Role) =>
  function Guarded() {
    if (can(role)) return <Screen />;
    return (
      <>
        <PageHead title="Esta tela não é do seu papel" />
        <p>
          Ela pede o papel de {ROLE_INFO[role].label} neste site. Quem administra o site
          pode mudar o seu.
        </p>
      </>
    );
  };
const route = <Path extends string>(
  path: Path,
  component: () => React.ReactNode,
  role: Role = 'VIEWER',
) =>
  createRoute({
    getParentRoute: () => root,
    path,
    component: guarded(component, role),
  });
const router = createRouter({
  routeTree: root.addChildren([
    route('/', Dashboard),
    route('/paginas', Pages),
    route('/paginas/nova', NewPage, 'EDITOR'),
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
    route('/loja', Store, 'ADMIN'),
    route('/loja/$pluginId', StorePlugin, 'ADMIN'),
    route('/plugins', Installed, 'ADMIN'),
    route('/colecoes', Collections),
    route('/conexoes', Connections, 'ADMIN'),
    route('/temas', Themes),
    route('/temas/$themeId', ThemeEditor),
    route('/midia', Media),
    route('/usuarios', Users, 'ADMIN'),
    route('/newsletter', Newsletter, 'PUBLISHER'),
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
        <SessionGate>
          <RouterProvider router={router} />
        </SessionGate>
      </QueryClientProvider>
    </OpenLabUIProvider>
  </StrictMode>,
);
