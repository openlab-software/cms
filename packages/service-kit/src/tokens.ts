import { createRemoteJWKSet, errors, jwtVerify, type JWTPayload } from 'jose';
import type { SignedUser } from './call-context.js';
import { env } from './env.js';

/**
 * Tokens OAuth2/OIDC. Há dois, e nenhum serve no lugar do outro:
 * - o do serviço (Client Credentials) diz qual serviço chama, e a audiência diz quais
 *   destinos ele pode chamar;
 * - o da pessoa (Authorization Code no BFF) diz em nome de quem.
 */
export const ADMIN_CLIENT = 'cms-admin';
export const USER_AUDIENCE = 'cms-api';

/** Quem emite os tokens, como aparece no campo `iss` (endereço visto pelo navegador). */
export const oidcIssuer = () => env('OIDC_ISSUER', 'http://localhost:8180/realms/cms');
/** O mesmo endereço, visto de dentro da rede dos serviços. */
export const oidcInternalUrl = () => env('OIDC_INTERNAL_URL', oidcIssuer());
const endpoint = (name: string) => `${oidcInternalUrl()}/protocol/openid-connect/${name}`;

let keys: ReturnType<typeof createRemoteJWKSet> | undefined;
const signingKeys = () => (keys ??= createRemoteJWKSet(new URL(endpoint('certs'))));

export class InvalidToken extends Error {}
/** Não deu para conferir (provedor fora do ar): não é culpa de quem chamou. */
export class IdentityUnavailable extends Error {}

async function verify(token: string, audience: string): Promise<JWTPayload> {
  try {
    const { payload } = await jwtVerify(token, signingKeys(), {
      issuer: oidcIssuer(),
      audience,
      algorithms: ['RS256'],
      clockTolerance: 5,
      requiredClaims: ['exp', 'sub', 'azp'],
    });
    // ID token e refresh token também são JWT assinados pelo mesmo emissor
    if (payload.typ !== 'Bearer') throw new InvalidToken('não é um token de acesso');
    return payload;
  } catch (error) {
    const isTokenProblem =
      error instanceof InvalidToken ||
      (error instanceof errors.JOSEError && !(error instanceof errors.JWKSTimeout));
    if (isTokenProblem) throw new InvalidToken((error as Error).message);
    throw new IdentityUnavailable(`Provedor de identidade: ${(error as Error).message}`);
  }
}

/** Confere o token de um serviço e devolve o nome dele. */
export async function verifyServiceToken(token: string, audience: string) {
  const { azp } = await verify(token, audience);
  if (azp === ADMIN_CLIENT) throw new InvalidToken('token de pessoa no lugar do serviço');
  return String(azp);
}

/** Confere o token de uma pessoa. */
export async function verifyUserToken(
  token: string,
): Promise<{ user: SignedUser; expiresAt: number }> {
  const claims = await verify(token, USER_AUDIENCE);
  if (claims.azp !== ADMIN_CLIENT) throw new InvalidToken('token sem pessoa logada');
  const email = String(claims.email ?? '');
  const user = { id: claims.sub!, email, name: String(claims.name || email) };
  return { user, expiresAt: claims.exp! };
}

let current: { token: string; renewAt: number } | undefined;
let pending: Promise<string> | undefined;

async function requestServiceToken(): Promise<string> {
  const response = await fetch(endpoint('token'), {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: env('SERVICE_CLIENT_ID'),
      client_secret: env('SERVICE_CLIENT_SECRET'),
    }),
    signal: AbortSignal.timeout(5000),
  });
  // 5xx é o provedor ainda subindo ou com problema, não o segredo errado
  if (response.status >= 500)
    throw new Error(`o provedor de identidade respondeu ${response.status}`);
  if (!response.ok)
    throw new Error(
      `o provedor de identidade recusou ${env('SERVICE_CLIENT_ID')} ` +
        `(${response.status}): confira SERVICE_CLIENT_SECRET`,
    );
  const body = (await response.json()) as { access_token: string; expires_in: number };
  // renova com folga, para o token não vencer no caminho
  const lifetime = Math.max(body.expires_in - 60, body.expires_in / 2);
  current = { token: body.access_token, renewAt: Date.now() + lifetime * 1000 };
  return body.access_token;
}

/** Token deste serviço, guardado em memória e renovado antes de vencer. */
export async function serviceToken(): Promise<string> {
  if (current && Date.now() < current.renewAt) return current.token;
  pending ??= requestServiceToken().finally(() => (pending = undefined));
  return pending;
}
