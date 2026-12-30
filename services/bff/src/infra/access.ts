import {
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
  type CallHandler,
  type CanActivate,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import { Observable } from 'rxjs';
import { currentCall, runWithCall, type CallContext } from '@cms/service-kit';
import { readCookie, SESSION_COOKIE } from './cookies.js';
import { rpc } from './grpc.js';
import { adminUrl } from './oidc.js';
import { includesRole, ROLE_NAMES, roleFrom, type Role } from './roles.js';
import { Sessions } from './sessions.js';

type RequestBody = Record<string, unknown> | undefined;
/** Papel mínimo da rota; a função serve às rotas em que ele depende do pedido. */
type AccessNeed = Role | 'PUBLIC' | 'SIGNED_IN' | ((body: RequestBody) => Role);

const ACCESS = 'cms:access';
/** Toda rota declara quem pode usá-la. Sem declaração, ninguém pode. */
export const Access = (need: AccessNeed) => SetMetadata(ACCESS, need);

interface AdminCall extends CallContext {
  role?: Role;
}
type IdentifiedRequest = FastifyRequest & { call?: AdminCall };

export interface SiteAccess {
  siteId: string;
  role: Role;
}
/** Sites da pessoa. Consultado a cada requisição: tirar o acesso vale na hora. */
export async function sitesOf(call: CallContext): Promise<SiteAccess[]> {
  const { sites } = await runWithCall(call, () => rpc.access().ListMySites({}));
  return (sites as { siteId: string; role: string }[]).map(({ siteId, role }) => ({
    siteId,
    role: roleFrom(role),
  }));
}

/** Site em que o papel da pessoa foi conferido. */
export const siteId = () => currentCall().siteId!;

export const hasRole = (needed: Role) => {
  const mine = (currentCall() as AdminCall).role;
  return !!mine && includesRole(mine, needed);
};

/** Para regras que só dá para conferir depois de ler o conteúdo. */
export function requireRole(needed: Role, mine = (currentCall() as AdminCall).role) {
  if (mine && includesRole(mine, needed)) return;
  throw new ForbiddenException(
    `Esta ação é de ${ROLE_NAMES[needed]}` +
      (mine ? `; o seu papel neste site é ${ROLE_NAMES[mine]}` : ''),
  );
}

@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: Sessions,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const need = this.reflector.getAllAndOverride<AccessNeed | undefined>(ACCESS, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (need === 'PUBLIC') return true;
    if (!need) throw new ForbiddenException('Rota sem regra de acesso');
    const request = context.switchToHttp().getRequest<IdentifiedRequest>();
    assertSameOrigin(request);
    const sessionId = readCookie(request, SESSION_COOKIE);
    const session = sessionId ? await this.sessions.find(sessionId) : null;
    if (!session) throw new UnauthorizedException('Entre para continuar');
    const call: AdminCall = {
      user: session.user,
      userToken: session.accessToken,
      userTokenExpiresAt: session.expiresAt,
    };
    if (need !== 'SIGNED_IN') {
      const sites = await sitesOf(call);
      const wanted = request.headers['x-site-id'];
      const site = wanted ? sites.find((mine) => mine.siteId === wanted) : sites[0];
      if (!site) throw new ForbiddenException('Você não tem acesso a este site');
      requireRole(
        typeof need === 'function' ? need(request.body as RequestBody) : need,
        site.role,
      );
      call.siteId = site.siteId;
      call.role = site.role;
    }
    request.call = call;
    return true;
  }
}

/**
 * Contra pedidos forjados por outra página: o cookie vai sozinho, mas este cabeçalho só o
 * painel consegue mandar (de outra origem o navegador pede permissão, e o BFF não dá).
 */
function assertSameOrigin({ method, headers }: FastifyRequest) {
  if (method === 'GET' || method === 'HEAD') return;
  const isFromAdmin = !headers.origin || headers.origin === new URL(adminUrl()).origin;
  if (!isFromAdmin || headers['x-cms-client'] !== 'admin')
    throw new ForbiddenException('Pedido de fora do painel');
}

/** Leva a identidade da pessoa a todas as chamadas gRPC feitas pela rota. */
@Injectable()
export class CallInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const { call } = context.switchToHttp().getRequest<IdentifiedRequest>();
    return new Observable((subscriber) =>
      runWithCall(call ?? {}, () => next.handle().subscribe(subscriber)),
    );
  }
}
