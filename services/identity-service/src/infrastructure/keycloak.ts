import { randomInt } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import {
  ADMIN_CLIENT,
  conflict,
  GrpcStatus,
  invalid,
  oidcInternalUrl,
  rpcError,
  serviceToken,
} from '@cms/service-kit';

export interface KeycloakUser {
  id: string;
  email: string;
  name: string;
}
interface UserRepresentation {
  id: string;
  username: string;
  email?: string;
  firstName?: string;
  lastName?: string;
}
interface ClientRepresentation {
  id: string;
  redirectUris: string[];
  attributes: Record<string, string>;
}
interface RealmRepresentation {
  smtpServer?: Record<string, string>;
}

const INVITE_LIFESPAN_SECONDS = 48 * 60 * 60;
/** Fluxo do realm: o login social só entra em conta que já existe. */
const LINK_INVITED_FLOW = 'vincular-convidado';

const toUser = (user: UserRepresentation): KeycloakUser => {
  const email = user.email ?? user.username;
  const name = [user.firstName, user.lastName].filter(Boolean).join(' ');
  return { id: user.id, email, name: name || email };
};

/** Sem letras e números que se confundem (0/O, 1/l/I): a senha pode ser ditada. */
function temporaryPassword(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pick = () => alphabet[randomInt(alphabet.length)];
  const block = () => Array.from({ length: 5 }, pick).join('');
  return [block(), block(), block()].join('-');
}

/** Admin API do Keycloak, com o token deste serviço (só ele tem esses papéis). */
@Injectable()
export class Keycloak {
  private readonly log = new Logger('Keycloak');

  private async request(method: string, path: string, body?: unknown): Promise<Response> {
    const base = oidcInternalUrl().replace('/realms/', '/admin/realms/');
    const response = await fetch(base + path, {
      method,
      headers: {
        authorization: `Bearer ${await serviceToken()}`,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(6000),
    });
    if (response.ok || (response.status === 404 && method === 'GET')) return response;
    const detail = await response.text();
    this.log.warn(`${method} ${path} → ${response.status} ${detail.slice(0, 300)}`);
    if (response.status === 409) throw conflict('Já existe uma conta com este e-mail');
    if (response.status === 400)
      throw invalid('O provedor de identidade recusou os dados');
    throw rpcError(
      GrpcStatus.UNAVAILABLE,
      `O provedor de identidade respondeu ${response.status}`,
    );
  }

  async findByEmail(email: string): Promise<KeycloakUser | null> {
    const query = new URLSearchParams({ email, exact: 'true' });
    const response = await this.request('GET', `/users?${query}`);
    const [user] = (await response.json()) as UserRepresentation[];
    return user ? toUser(user) : null;
  }

  async create(email: string, name: string): Promise<KeycloakUser> {
    const response = await this.request('POST', '/users', {
      username: email,
      email,
      firstName: name,
      enabled: true,
      // quem convida responde pelo endereço
      emailVerified: true,
    });
    const id = response.headers.get('location')!.split('/').at(-1)!;
    return { id, email, name };
  }

  /** A pessoa troca a senha temporária no primeiro acesso. */
  async setTemporaryPassword(userId: string, password = temporaryPassword()) {
    await this.request('PUT', `/users/${userId}/reset-password`, {
      type: 'password',
      value: password,
      temporary: true,
    });
    return password;
  }

  /** Senha definitiva, sem pedir a troca: só para as contas de exemplo. */
  async setPassword(userId: string, password: string) {
    await this.request('PUT', `/users/${userId}/reset-password`, {
      type: 'password',
      value: password,
      temporary: false,
    });
  }

  async hasPassword(userId: string): Promise<boolean> {
    const response = await this.request('GET', `/users/${userId}/credentials`);
    const credentials = (await response.json()) as { type: string }[];
    return credentials.some(({ type }) => type === 'password');
  }

  async canSendEmail(): Promise<boolean> {
    const realm = (await (await this.request('GET', '')).json()) as RealmRepresentation;
    return !!realm.smtpServer?.host;
  }

  /** E-mail com um link para a pessoa criar a própria senha. */
  async emailPasswordLink(userId: string) {
    const query = new URLSearchParams({
      client_id: ADMIN_CLIENT,
      lifespan: String(INVITE_LIFESPAN_SECONDS),
    });
    await this.request('PUT', `/users/${userId}/execute-actions-email?${query}`, [
      'UPDATE_PASSWORD',
    ]);
  }

  async endSessions(userId: string) {
    await this.request('POST', `/users/${userId}/logout`);
  }

  /* ---------- configuração do realm a partir do ambiente ---------- */

  /** O login só volta para o painel. O endereço muda entre desenvolvimento e produção. */
  async configureAdminUrl(adminUrl: string) {
    const path = '/clients';
    const found = await this.request('GET', `${path}?clientId=${ADMIN_CLIENT}`);
    const [client] = (await found.json()) as ClientRepresentation[];
    const redirectUris = [`${adminUrl}/api/auth/callback`];
    if (client.redirectUris.join() === redirectUris.join()) return;
    await this.request('PUT', `${path}/${client.id}`, {
      ...client,
      baseUrl: adminUrl,
      redirectUris,
      attributes: {
        ...client.attributes,
        'post.logout.redirect.uris': `${adminUrl}/*`,
      },
    });
  }

  async configureEmail(smtpServer: Record<string, string>) {
    await this.request('PUT', '', { smtpServer, resetPasswordAllowed: true });
  }

  /** Liga, atualiza ou desliga o botão "Entrar com Google". */
  async configureGoogle(credentials?: { clientId: string; clientSecret: string }) {
    const path = '/identity-provider/instances';
    const found = await this.request('GET', `${path}/google`);
    if (!credentials) {
      if (found.status === 404) return;
      const provider = (await found.json()) as { enabled: boolean };
      if (provider.enabled)
        await this.request('PUT', `${path}/google`, { ...provider, enabled: false });
      return;
    }
    const provider = {
      alias: 'google',
      providerId: 'google',
      enabled: true,
      // o Google confirma o endereço antes de emitir o token
      trustEmail: true,
      firstBrokerLoginFlowAlias: LINK_INVITED_FLOW,
      config: {
        ...credentials,
        defaultScope: 'openid email profile',
        syncMode: 'IMPORT',
      },
    };
    if (found.status === 404) await this.request('POST', path, provider);
    else await this.request('PUT', `${path}/google`, provider);
  }
}
