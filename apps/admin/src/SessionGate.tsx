import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import {
  announceSignIn,
  listenForSignIn,
  openSession,
  reloginUrl,
  SIGNED_IN_PATH,
  signOut,
  useSession,
} from '@/lib/session';
import { Button, FormDialog, styles } from '@/ui/components';

/** Só mostra o painel a quem entrou e participa de algum site. */
export function SessionGate({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<'loading' | 'ready'>('loading');
  const [error, setError] = useState('');
  const { session, site } = useSession();
  const isSignedInTab = window.location.pathname === SIGNED_IN_PATH;

  const load = () => {
    setError('');
    openSession()
      .then((result) => {
        if (result !== 'ready') return;
        if (isSignedInTab) announceSignIn();
        setState('ready');
      })
      .catch((problem: Error) => setError(problem.message));
  };
  useEffect(() => {
    load();
    listenForSignIn(queryClient);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (error)
    return (
      <main className={styles.gate}>
        <h1>O painel não abriu</h1>
        <div role="alert" className={styles.alert.error}>
          {error}
        </div>
        <div>
          <Button variant="primary" onPress={load}>
            Tentar de novo
          </Button>
        </div>
      </main>
    );
  if (state === 'loading')
    return (
      <main className={styles.gate} role="status">
        Abrindo o painel…
      </main>
    );
  if (isSignedInTab)
    return (
      <main className={styles.gate}>
        <h1>Você entrou de novo</h1>
        <p>Pode fechar esta aba e continuar de onde parou na outra.</p>
      </main>
    );
  if (!site)
    return (
      <main className={styles.gate}>
        <h1>Você ainda não tem acesso a um site</h1>
        <p>
          Você entrou como {session?.user.email}. Peça a quem administra o site para
          adicionar este e-mail em Usuários.
        </p>
        <div className={styles.row}>
          <Button variant="primary" onPress={() => window.location.reload()}>
            Verificar de novo
          </Button>
          <Button onPress={() => void signOut()}>Sair</Button>
        </div>
      </main>
    );
  return (
    <>
      {children}
      <SessionExpired />
    </>
  );
}

/** O login acontece em outra aba, para não perder o que está sendo editado nesta. */
function SessionExpired() {
  const expired = useSession((state) => state.expired);
  if (!expired) return null;
  return (
    <FormDialog
      title="Sua sessão terminou"
      onClose={() => useSession.setState({ expired: false })}
    >
      <p>
        Entre de novo para continuar. O login abre em outra aba, e o que está nesta tela
        não se perde.
      </p>
      <div className={styles.row}>
        <a className={styles.button.primary} href={reloginUrl} target="_blank">
          Entrar de novo
        </a>
        <Button variant="ghost" onPress={() => useSession.setState({ expired: false })}>
          Agora não
        </Button>
      </div>
    </FormDialog>
  );
}
