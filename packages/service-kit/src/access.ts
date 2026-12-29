import {
  Logger,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { status, type Metadata } from '@grpc/grpc-js';
import { from, mergeMap, Observable } from 'rxjs';
import { runWithCall, type CallContext } from './call-context.js';
import { notFound, rpcError } from './grpc.js';
import {
  IdentityUnavailable,
  InvalidToken,
  verifyServiceToken,
  verifyUserToken,
} from './tokens.js';

type SiteId = string | null | undefined;
/**
 * Sites donos do que a requisição cita. `null` = não existe; `undefined` = não
 * citado.
 */
export type SiteOwner = (
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  request: any,
) => SiteId | SiteId[] | Promise<SiteId | SiteId[]>;

/**
 * Regra de um método gRPC para as chamadas que vêm do BFF:
 * - `public`: o site público usa, sem ninguém logado;
 * - `signed-in`: exige pessoa logada, sem depender de site;
 * - função: exige pessoa logada, e tudo o que a requisição cita tem de ser do site em que
 *   o papel dela foi conferido.
 * Método sem regra não atende o BFF. Os outros serviços já são limitados pela
 * audiência do token deles, mas também não saem do site quando agem por alguém.
 */
export type AccessRule = 'public' | 'signed-in' | SiteOwner;
export type AccessRules = Record<string, AccessRule>;

/** Regra comum: a requisição já diz o site. */
export const requestSite: SiteOwner = (request) => request.siteId || null;

const bearer = (value: unknown) => /^Bearer (.+)$/i.exec(String(value ?? ''))?.[1];
const denied = (message: string) => rpcError(status.PERMISSION_DENIED, message);
const unauthenticated = (message: string) => rpcError(status.UNAUTHENTICATED, message);

/** Confere quem chama cada método gRPC. Sem token de serviço válido, nada é atendido. */
export class AccessInterceptor implements NestInterceptor {
  private readonly log = new Logger('Acesso');

  constructor(
    private readonly serviceName: string,
    private readonly rules: AccessRules,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'rpc') return next.handle();
    const [request, metadata, call] = context.getArgs() as [
      Record<string, unknown>,
      Metadata,
      { getPath(): string },
    ];
    // '/cms.content.v1.PageService/GetPage' → 'PageService.GetPage'
    const method = call.getPath().split('.').at(-1)!.replace('/', '.');
    return from(this.authorize(method, request, metadata)).pipe(
      mergeMap(
        (callContext) =>
          new Observable((subscriber) =>
            runWithCall(callContext, () => next.handle().subscribe(subscriber)),
          ),
      ),
    );
  }

  private async authorize(
    method: string,
    request: Record<string, unknown>,
    metadata: Metadata,
  ): Promise<CallContext> {
    const context = await this.identify(method, metadata);
    const isBff = context.caller === 'bff';
    const rule = this.rules[method];
    if (isBff && !rule) throw denied(`${method} não atende o BFF`);
    if (isBff && rule !== 'public' && !context.user)
      throw unauthenticated(`${method} exige uma pessoa logada`);
    if (context.user && typeof rule === 'function')
      await this.checkSite(method, rule, request, context);
    // quem age é a pessoa do token, não a que a requisição diz ser
    if (isBff && context.user)
      request.actor = { id: context.user.id, displayName: context.user.name };
    return context;
  }

  private async identify(method: string, metadata: Metadata): Promise<CallContext> {
    const serviceToken = bearer(metadata.get('authorization')[0]);
    if (!serviceToken) throw unauthenticated('Chamada sem token de serviço');
    const userToken = bearer(metadata.get('x-user-token')[0]);
    try {
      const caller = await verifyServiceToken(serviceToken, this.serviceName);
      const siteId = String(metadata.get('x-site-id')[0] ?? '') || undefined;
      if (!userToken) return { caller, siteId };
      const { user, expiresAt } = await verifyUserToken(userToken);
      return { caller, siteId, user, userToken, userTokenExpiresAt: expiresAt };
    } catch (error) {
      if (error instanceof InvalidToken) {
        this.log.warn(`${method} recusado: ${error.message}`);
        throw unauthenticated('Token inválido');
      }
      if (error instanceof IdentityUnavailable)
        throw rpcError(status.UNAVAILABLE, error.message);
      throw error;
    }
  }

  private async checkSite(
    method: string,
    owner: SiteOwner,
    request: Record<string, unknown>,
    context: CallContext,
  ) {
    const owners = [await owner(request)].flat().filter((site) => site !== undefined);
    if (context.siteId && owners.every((site) => site === context.siteId)) return;
    if (owners.some((site) => site !== null))
      this.log.warn(`${method} recusado: ${context.user!.id} fora do próprio site`);
    // a resposta é a mesma de algo que não existe, para não revelar o que há em outro
    // site
    throw notFound('Registro');
  }
}
