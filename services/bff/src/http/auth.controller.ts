import { Controller, Get, HttpCode, Logger, Post, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { currentCall, oidcIssuer, runWithCall } from '@cms/service-kit';
import { Access, sitesOf } from '#infra/access.js';
import { LOGIN_COOKIE, readCookie, SESSION_COOKIE, writeCookie } from '#infra/cookies.js';
import { rpc } from '#infra/grpc.js';
import { adminUrl, OidcClient, type PendingLogin } from '#infra/oidc.js';
import { Sessions } from '#infra/sessions.js';

const LOGIN_SECONDS = 15 * 60;

/** Só caminhos do próprio painel: um endereço de fora aqui serviria para golpes. */
function localPath(returnTo?: string): string {
  const base = adminUrl();
  if (!returnTo?.startsWith('/') || !URL.canParse(returnTo, base)) return '/';
  const url = new URL(returnTo, base);
  const isLocal = url.origin === new URL(base).origin && !url.pathname.startsWith('//');
  return isLocal ? url.pathname + url.search : '/';
}

const failurePage = () => `<!doctype html>
<html lang="pt-BR"><meta charset="utf-8">
<meta name="viewport" content="width=device-width"><title>Não foi possível entrar</title>
<body style="font:16px/1.5 monospace;max-width:36rem;margin:15vh auto;padding:0 1rem">
<h1 style="font-size:1.5rem">Não foi possível entrar</h1>
<p>O login demorou demais ou foi aberto em outra aba.
Se acontecer de novo, confira se o navegador aceita cookies deste endereço.</p>
<p><a href="${adminUrl()}/">Entrar de novo</a></p></body></html>`;

/** Login pelo provedor de identidade. O navegador nunca recebe os tokens. */
@Controller('auth')
export class AuthController {
  private readonly log = new Logger('Login');

  constructor(
    private readonly oidc: OidcClient,
    private readonly sessions: Sessions,
  ) {}

  @Get('login')
  @Access('PUBLIC')
  async login(@Res() reply: FastifyReply, @Query('returnTo') returnTo?: string) {
    const { url, pending } = await this.oidc.startLogin(localPath(returnTo));
    writeCookie(
      reply,
      LOGIN_COOKIE,
      await this.sessions.keep(pending, LOGIN_SECONDS),
      LOGIN_SECONDS,
    );
    return reply.header('cache-control', 'no-store').redirect(url, 302);
  }

  @Get('callback')
  @Access('PUBLIC')
  async callback(@Req() request: FastifyRequest, @Res() reply: FastifyReply) {
    void reply.header('cache-control', 'no-store');
    const loginId = readCookie(request, LOGIN_COOKIE);
    writeCookie(reply, LOGIN_COOKIE);
    const query = request.url.split('?')[1] ?? '';
    try {
      const pending = loginId ? await this.sessions.take<PendingLogin>(loginId) : null;
      if (!pending) throw new Error('login em curso não encontrado');
      const id = await this.sessions.start(await this.oidc.finishLogin(query, pending));
      await this.recordLogin(id);
      writeCookie(reply, SESSION_COOKIE, id);
      return reply.redirect(`${adminUrl()}${pending.returnTo}`, 302);
    } catch (error) {
      this.log.warn(`Login não concluído: ${(error as Error).message}`);
      return reply
        .status(400)
        .header('content-type', 'text/html; charset=utf-8')
        .send(failurePage());
    }
  }

  @Get('session')
  @Access('SIGNED_IN')
  async session() {
    const call = currentCall();
    const sites = await sitesOf(call);
    return {
      user: call.user,
      // onde a pessoa troca o próprio nome e a senha
      accountUrl: `${oidcIssuer()}/account`,
      sites: await Promise.all(
        sites.map(async ({ siteId, role }) => {
          const { site } = await runWithCall({ ...call, siteId }, () =>
            rpc.sites().GetSite({ siteId }),
          );
          return { id: siteId, name: site.name as string, role };
        }),
      ),
    };
  }

  @Post('logout')
  @HttpCode(200)
  @Access('SIGNED_IN')
  async logout(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const id = readCookie(request, SESSION_COOKIE)!;
    const session = await this.sessions.find(id);
    await this.sessions.end(id);
    writeCookie(reply, SESSION_COOKIE);
    return { redirectTo: await this.oidc.logoutUrl(session?.idToken ?? '') };
  }

  /** Só informativo (nome atualizado e último acesso): não impede ninguém de entrar. */
  private async recordLogin(id: string) {
    const session = await this.sessions.find(id);
    if (!session) return;
    const call = {
      user: session.user,
      userToken: session.accessToken,
      userTokenExpiresAt: session.expiresAt,
    };
    await runWithCall(call, () => rpc.access().RecordLogin({})).catch((error: Error) =>
      this.log.warn(`Último acesso não registrado: ${error.message}`),
    );
  }
}
