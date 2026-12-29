import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import * as oidc from 'openid-client';
import { ADMIN_CLIENT, env, oidcInternalUrl, oidcIssuer } from '@cms/service-kit';

export interface TokenSet {
  accessToken: string;
  refreshToken: string;
  idToken: string;
}
/** O que o BFF guarda enquanto a pessoa está na tela de login. */
export interface PendingLogin {
  state: string;
  nonce: string;
  codeVerifier: string;
  returnTo: string;
}

/** Endereço do painel no navegador. */
export const adminUrl = () =>
  env('ADMIN_PUBLIC_URL', 'http://localhost:8081').replace(/\/$/, '');
const callbackUrl = () => `${adminUrl()}/api/auth/callback`;

/** Login das pessoas: Authorization Code com PKCE, conduzido pelo BFF. */
@Injectable()
export class OidcClient {
  private configuration?: Promise<oidc.Configuration>;

  private configure() {
    this.configuration ??= this.discover().catch((error) => {
      this.configuration = undefined;
      throw new ServiceUnavailableException(
        `Provedor de identidade indisponível: ${(error as Error).message}`,
      );
    });
    return this.configuration;
  }

  /**
   * Lê os endereços pela rede interna. O emissor é o endereço público, por isso a
   * conferência
   * é feita aqui e não pela descoberta da biblioteca, que espera os dois iguais.
   */
  private async discover() {
    const response = await fetch(
      `${oidcInternalUrl()}/.well-known/openid-configuration`,
      { signal: AbortSignal.timeout(5000) },
    );
    if (!response.ok) throw new Error(`resposta ${response.status}`);
    const server = (await response.json()) as oidc.ServerMetadata;
    if (server.issuer !== oidcIssuer())
      throw new Error(`emissor ${server.issuer}, esperado ${oidcIssuer()}`);
    const configuration = new oidc.Configuration(
      server,
      ADMIN_CLIENT,
      env('CMS_ADMIN_CLIENT_SECRET'),
    );
    // dentro da rede dos serviços o Keycloak atende por HTTP
    if (oidcInternalUrl().startsWith('http:')) oidc.allowInsecureRequests(configuration);
    return configuration;
  }

  async startLogin(returnTo: string): Promise<{ url: string; pending: PendingLogin }> {
    const configuration = await this.configure();
    const pending = {
      state: oidc.randomState(),
      nonce: oidc.randomNonce(),
      codeVerifier: oidc.randomPKCECodeVerifier(),
      returnTo,
    };
    const url = oidc.buildAuthorizationUrl(configuration, {
      redirect_uri: callbackUrl(),
      scope: 'openid profile email',
      state: pending.state,
      nonce: pending.nonce,
      code_challenge: await oidc.calculatePKCECodeChallenge(pending.codeVerifier),
      code_challenge_method: 'S256',
      ui_locales: 'pt-BR',
    });
    return { url: url.href, pending };
  }

  async finishLogin(query: string, pending: PendingLogin): Promise<TokenSet> {
    const tokens = await oidc.authorizationCodeGrant(
      await this.configure(),
      new URL(`${callbackUrl()}?${query}`),
      {
        expectedState: pending.state,
        expectedNonce: pending.nonce,
        pkceCodeVerifier: pending.codeVerifier,
        idTokenExpected: true,
      },
    );
    return {
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token ?? '',
      idToken: tokens.id_token ?? '',
    };
  }

  /** `null` quando a sessão acabou no provedor; erro quando ele não respondeu. */
  async refresh(refreshToken: string): Promise<
    | (Partial<TokenSet> & {
        accessToken: string;
      })
    | null
  > {
    try {
      const tokens = await oidc.refreshTokenGrant(await this.configure(), refreshToken);
      return {
        accessToken: tokens.access_token,
        ...(tokens.refresh_token ? { refreshToken: tokens.refresh_token } : {}),
        ...(tokens.id_token ? { idToken: tokens.id_token } : {}),
      };
    } catch (error) {
      if (error instanceof oidc.ResponseBodyError && error.error === 'invalid_grant')
        return null;
      throw new ServiceUnavailableException('O provedor de identidade não respondeu');
    }
  }

  /** Endereço que encerra também a sessão do provedor, senão o login voltaria sozinho. */
  async logoutUrl(idToken: string): Promise<string> {
    return oidc.buildEndSessionUrl(await this.configure(), {
      id_token_hint: idToken,
      post_logout_redirect_uri: `${adminUrl()}/`,
    }).href;
  }
}
