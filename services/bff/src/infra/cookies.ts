import type { FastifyReply, FastifyRequest } from 'fastify';
import { adminUrl } from './oidc.js';

// com HTTPS, o prefixo __Host- impede outro subdomínio de criar o cookie
const isSecure = () => adminUrl().startsWith('https:');
const fullName = (name: string) => (isSecure() ? `__Host-${name}` : name);

export const SESSION_COOKIE = 'cms_session';
export const LOGIN_COOKIE = 'cms_login';

export function readCookie(request: FastifyRequest, name: string): string | undefined {
  const prefix = `${fullName(name)}=`;
  return (request.headers.cookie ?? '')
    .split('; ')
    .find((cookie) => cookie.startsWith(prefix))
    ?.slice(prefix.length);
}

/** Cookie que o JavaScript da página não lê; sem `value`, apaga. */
export function writeCookie(
  reply: FastifyReply,
  name: string,
  value = '',
  maxAge?: number,
) {
  const attributes = [
    `${fullName(name)}=${value}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    ...(isSecure() ? ['Secure'] : []),
    ...(value ? [] : ['Max-Age=0']),
    ...(value && maxAge ? [`Max-Age=${maxAge}`] : []),
  ];
  // o Fastify junta vários Set-Cookie da mesma resposta
  void reply.header('set-cookie', attributes.join('; '));
}
