import { useEffect } from 'react';
import { create } from 'zustand';
import type { QueryClient } from '@tanstack/react-query';

/** Do menor para o maior: cada papel inclui os anteriores. */
export const ROLES = ['VIEWER', 'EDITOR', 'PUBLISHER', 'ADMIN'] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_INFO: Record<Role, { label: string; description: string }> = {
  VIEWER: { label: 'Leitor', description: 'Só consulta.' },
  EDITOR: { label: 'Editor', description: 'Cria e edita rascunhos, mas não publica.' },
  PUBLISHER: { label: 'Publicador', description: 'Edita, aprova e publica.' },
  ADMIN: {
    label: 'Administrador',
    description: 'Faz tudo, inclusive cuidar de usuários e plugins.',
  },
};

export interface SessionSite {
  id: string;
  name: string;
  role: Role;
}
export interface Session {
  user: { id: string; email: string; name: string };
  accountUrl: string;
  sites: SessionSite[];
}

interface SessionState {
  session: Session | null;
  site: SessionSite | null;
  /** O login venceu com o painel aberto: nada na tela é descartado. */
  expired: boolean;
  /** Aumenta a cada novo login feito com o painel aberto. */
  renewals: number;
}
export const useSession = create<SessionState>(() => ({
  session: null,
  site: null,
  expired: false,
  renewals: 0,
}));

const SITE_KEY = 'cms_site';
export const currentSiteId = () => useSession.getState().site?.id;
/** O BFF confere de novo em cada pedido; aqui é só para não oferecer o que ele recusa. */
export const can = (needed: Role) => {
  const role = useSession.getState().site?.role;
  return !!role && ROLES.indexOf(role) >= ROLES.indexOf(needed);
};
/** O que já está no ar só muda com o papel de Publicador. */
export const canChange = (item: { publishedVersion?: unknown }) =>
  can(item.publishedVersion ? 'PUBLISHER' : 'EDITOR');

const loginUrl = (returnTo: string) =>
  `/api/auth/login?returnTo=${encodeURIComponent(returnTo)}`;

async function fetchSession(): Promise<Session | null> {
  const response = await fetch('/api/auth/session');
  if (response.status === 401) return null;
  const body = (await response.json().catch(() => ({}))) as Session & { detail?: string };
  if (!response.ok) throw new Error(body.detail ?? `Erro ${response.status}`);
  return body;
}

/** Ao abrir o painel: sem login, vai para a tela de entrada e volta para esta página. */
export async function openSession(): Promise<'ready' | 'leaving'> {
  const session = await fetchSession();
  if (!session) {
    window.location.replace(loginUrl(window.location.pathname + window.location.search));
    return 'leaving';
  }
  const chosen = localStorage.getItem(SITE_KEY);
  const site = session.sites.find(({ id }) => id === chosen) ?? session.sites[0] ?? null;
  useSession.setState({ session, site });
  return 'ready';
}

/** Trocar de site recarrega o painel: nada do anterior pode ficar na memória. */
export function chooseSite(id: string) {
  localStorage.setItem(SITE_KEY, id);
  window.location.assign('/');
}

export async function signOut() {
  const response = await fetch('/api/auth/logout', {
    method: 'POST',
    headers: { 'x-cms-client': 'admin' },
  });
  const { redirectTo } = (await response.json().catch(() => ({}))) as {
    redirectTo?: string;
  };
  // sem resposta do BFF a sessão já não vale: a página inicial pede um novo login
  window.location.assign(redirectTo ?? '/');
}

/* ---------- entrar de novo sem perder o que está aberto ---------- */

/** Página aberta em outra aba só para o login; ela avisa esta por aqui. */
export const SIGNED_IN_PATH = '/entrou';
const channel = new BroadcastChannel('cms-session');
export const reloginUrl = loginUrl(SIGNED_IN_PATH);
export const announceSignIn = () => channel.postMessage('signed-in');

export function listenForSignIn(queryClient: QueryClient) {
  channel.onmessage = async () => {
    const before = useSession.getState();
    const session = await fetchSession().catch(() => null);
    if (!session || !before.session) return;
    // outra pessoa entrou: o que está na tela não é dela
    if (session.user.id !== before.session.user.id) return window.location.assign('/');
    useSession.setState({ expired: false, renewals: before.renewals + 1 });
    // o documento aberto no editor fica como está; o resto busca de novo
    const isOpenDocument = (key: unknown) => key === 'version' || key === 'head';
    void queryClient.invalidateQueries({
      predicate: (query) =>
        query.state.status === 'error' && !isOpenDocument(query.queryKey[0]),
    });
  };
}

/** Um salvamento que falhou porque o login venceu é refeito depois do novo login. */
export function useRetryAfterSignIn(retry: () => void) {
  const renewals = useSession((state) => state.renewals);
  useEffect(() => {
    if (renewals) retry();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renewals]);
}
