import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Ellipsis, KeyRound, UserMinus, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/lib/api';
import { ROLE_INFO, ROLES, useSession, type Role } from '@/lib/session';
import {
  ActionMenu,
  ask,
  Badge,
  Button,
  ErrorBox,
  Field,
  FormDialog,
  PageHead,
  SelectField,
  styles,
  Table,
  TableBody,
  TableHeader,
  Td,
  Th,
  Tr,
} from '@/ui/components';

interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  invitedAt: string;
  lastLoginAt: string | null;
}
interface Credential {
  emailSent: boolean;
  temporaryPassword: string;
}
/** O que mostrar depois de convidar alguém ou de gerar uma senha. */
interface Outcome {
  name: string;
  email: string;
  credential: Credential | null;
}

const roleOptions = [...ROLES]
  .reverse()
  .map((role) => ({ value: role, label: ROLE_INFO[role].label }));

export function Users() {
  const queryClient = useQueryClient();
  const myId = useSession((state) => state.session?.user.id);
  const siteName = useSession((state) => state.site?.name);
  const [inviting, setInviting] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const users = useQuery({
    queryKey: ['users'],
    queryFn: () => api<User[]>('/users'),
  });
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['users'] });
    void queryClient.invalidateQueries({ queryKey: ['people'] });
  };
  const afterChange = (user: User) => {
    // quem muda o próprio papel precisa do painel com as permissões novas
    if (user.id === myId) window.location.assign('/');
    else refresh();
  };
  const changeRole = useMutation({
    mutationFn: ({ user, role }: { user: User; role: Role }) =>
      api(`/users/${user.id}`, { method: 'PATCH', body: { role } }),
    onSuccess: (_result, { user }) => afterChange(user),
  });
  const remove = useMutation({
    mutationFn: (user: User) => api(`/users/${user.id}`, { method: 'DELETE' }),
    onSuccess: (_result, user) => afterChange(user),
  });
  const resetPassword = useMutation({
    mutationFn: (user: User) =>
      api<Credential>(`/users/${user.id}/password`, { method: 'POST' }),
    onSuccess: (credential, { name, email }) => setOutcome({ name, email, credential }),
  });

  const askRole = (user: User, role: Role) => {
    if (role === user.role) return;
    if (user.id !== myId) return changeRole.mutate({ user, role });
    ask(
      `Mudar o seu próprio papel para ${ROLE_INFO[role].label}?`,
      () => changeRole.mutate({ user, role }),
      {
        action: 'Mudar o meu papel',
        detail: 'Você deixa de cuidar dos usuários. Só outro administrador desfaz isso.',
      },
    );
  };

  return (
    <>
      <PageHead title="Usuários">
        <Button variant="primary" onPress={() => setInviting(true)}>
          <UserPlus aria-hidden />
          Convidar pessoa
        </Button>
      </PageHead>
      <p className={styles.muted}>
        Quem entra no painel de {siteName} e o que cada pessoa pode fazer. O papel vale só
        neste site.
      </p>
      <ErrorBox
        error={users.error ?? changeRole.error ?? remove.error ?? resetPassword.error}
      />
      <Table>
        <TableHeader>
          <Tr>
            <Th>Pessoa</Th>
            <Th>Papel</Th>
            <Th>Último acesso</Th>
            <Th>
              <span className={styles.srOnly}>Ações</span>
            </Th>
          </Tr>
        </TableHeader>
        <TableBody>
          {users.isLoading && (
            <Tr>
              <Td colSpan={4}>
                <span className={styles.muted}>Carregando…</span>
              </Td>
            </Tr>
          )}
          {(users.data ?? []).map((user) => (
            <Tr key={user.id}>
              <Td>
                <strong>{user.name}</strong>
                {user.id === myId && <span className={styles.help}> (você)</span>}
                <div className={styles.help}>{user.email}</div>
              </Td>
              <Td>
                <SelectField
                  label={`Papel de ${user.name}`}
                  isLabelHidden
                  value={user.role}
                  onChange={(role) => askRole(user, role as Role)}
                  options={roleOptions}
                  isDisabled={changeRole.isPending}
                />
              </Td>
              <Td>
                {user.lastLoginAt ? (
                  new Date(user.lastLoginAt).toLocaleString('pt-BR')
                ) : (
                  <Badge tone="warn">Ainda não entrou</Badge>
                )}
              </Td>
              <Td>
                <ActionMenu
                  label={`Mais ações de ${user.name}`}
                  trigger={<Ellipsis aria-hidden />}
                  items={[
                    {
                      label: 'Gerar nova senha',
                      icon: KeyRound,
                      isDisabled: user.id === myId,
                      onSelect: () =>
                        ask(
                          `Gerar uma nova senha para ${user.name}?`,
                          () => resetPassword.mutate(user),
                          {
                            action: 'Gerar nova senha',
                            detail:
                              'A senha atual deixa de valer e a pessoa sai de onde ' +
                              'estiver conectada.',
                          },
                        ),
                    },
                    'separator',
                    {
                      label: 'Tirar do site',
                      icon: UserMinus,
                      danger: true,
                      onSelect: () =>
                        ask(`Tirar ${user.name} deste site?`, () => remove.mutate(user), {
                          action: 'Tirar do site',
                          detail:
                            'O acesso acaba na hora. O que a pessoa fez continua no ' +
                            'histórico, com o nome dela.',
                        }),
                    },
                  ]}
                />
              </Td>
            </Tr>
          ))}
        </TableBody>
      </Table>
      <section className={styles.card} aria-label="O que cada papel faz">
        <h2>O que cada papel faz</h2>
        <dl className={styles.definitions}>
          {roleOptions.map(({ value, label }) => (
            <div key={value}>
              <dt>{label}</dt>
              <dd>{ROLE_INFO[value].description}</dd>
            </div>
          ))}
        </dl>
      </section>
      {inviting && (
        <InviteDialog
          onClose={() => setInviting(false)}
          onInvited={(result) => {
            setInviting(false);
            setOutcome(result);
            refresh();
          }}
        />
      )}
      {outcome && <OutcomeDialog {...outcome} onClose={() => setOutcome(null)} />}
    </>
  );
}

function InviteDialog({
  onClose,
  onInvited,
}: {
  onClose: () => void;
  onInvited: (outcome: Outcome) => void;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('EDITOR');
  const invite = useMutation({
    mutationFn: () =>
      api<{ user: User; credential: Credential | null }>('/users', {
        method: 'POST',
        body: { name, email, role },
      }),
    onSuccess: ({ user, credential }) =>
      onInvited({ name: user.name, email: user.email, credential }),
  });
  return (
    <FormDialog title="Convidar pessoa" onClose={onClose}>
      <form
        className={styles.stack}
        onSubmit={(event) => {
          event.preventDefault();
          invite.mutate();
        }}
      >
        <Field label="Nome" value={name} onChange={setName} isRequired />
        <Field
          label="E-mail"
          type="email"
          value={email}
          onChange={setEmail}
          isRequired
          description="Para entrar com Google, use o e-mail da conta Google da pessoa."
        />
        <SelectField
          label="Papel"
          value={role}
          onChange={(value) => setRole(value as Role)}
          options={roleOptions}
          description={ROLE_INFO[role].description}
        />
        <ErrorBox error={invite.error} />
        <div className={styles.row}>
          <Button
            type="submit"
            variant="primary"
            isDisabled={!name.trim() || !email.trim() || invite.isPending}
          >
            {invite.isPending ? 'Convidando…' : 'Convidar'}
          </Button>
          <Button variant="ghost" onPress={onClose}>
            Cancelar
          </Button>
        </div>
      </form>
    </FormDialog>
  );
}

function OutcomeDialog({
  name,
  email,
  credential,
  onClose,
}: Outcome & { onClose: () => void }) {
  const [copied, setCopied] = useState('');
  const password = credential?.temporaryPassword;
  const copy = async () => {
    const { origin } = window.location;
    const text = `Painel: ${origin}\nE-mail: ${email}\nSenha: ${password}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied('Copiado: endereço, e-mail e senha.');
    } catch {
      setCopied('O navegador não deixou copiar. Selecione a senha acima.');
    }
  };
  return (
    <FormDialog
      title={password ? `Senha temporária de ${name}` : `${name} já pode entrar`}
      onClose={onClose}
    >
      <div className={styles.stack}>
        {password ? (
          <>
            <p>
              Envie estes dados à pessoa por um meio seguro. No primeiro acesso ela cria a
              própria senha.
            </p>
            <div>
              <div className={styles.help}>{email}</div>
              <code className={styles.secret}>{password}</code>
            </div>
            <p className={styles.help}>
              A senha não aparece de novo. Se perder, gere outra na lista.
            </p>
          </>
        ) : credential?.emailSent ? (
          <p>Enviamos para {email} um link para criar a senha. Ele vale por 48 horas.</p>
        ) : (
          <p>
            {email} já tinha conta no OpenLab CMS e entra como sempre. Este site aparece
            para a pessoa no próximo acesso.
          </p>
        )}
        <div className={styles.row}>
          {password && (
            <Button variant="primary" onPress={() => void copy()}>
              <Copy aria-hidden />
              Copiar dados de acesso
            </Button>
          )}
          <Button onPress={onClose}>Fechar</Button>
        </div>
        <span role="status" className={styles.help}>
          {copied}
        </span>
      </div>
    </FormDialog>
  );
}
