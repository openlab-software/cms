import { setTimeout as sleep } from 'node:timers/promises';
import { Injectable, Logger } from '@nestjs/common';
import { env, grpcClient } from '@cms/service-kit';
import { Keycloak } from '#infrastructure/keycloak.js';
import { UsersService } from './users.service.js';

const sites = () =>
  grpcClient('cms.content.v1.SiteService', 'CONTENT_GRPC_URL', 'localhost:50051');
const RETRY_MS = 5000;

/** Deixa o provedor de identidade como o .env pede e cria o primeiro administrador. */
@Injectable()
export class SetupService {
  private readonly log = new Logger('Preparação');

  constructor(
    private readonly keycloak: Keycloak,
    private readonly users: UsersService,
  ) {}

  /** Repete até dar certo: o Keycloak e o content-service podem subir depois. */
  async run() {
    let lastProblem = '';
    for (;;) {
      try {
        await this.keycloak.configureAdminUrl(env('ADMIN_PUBLIC_URL').replace(/\/$/, ''));
        await this.configureEmail();
        await this.configureGoogle();
        const { site } = await sites().GetSite({ siteId: '' });
        await this.users.ensureFirstAdmin(
          site.id,
          env('ADMIN_EMAIL'),
          env('ADMIN_PASSWORD'),
        );
        await this.createExamples(site.id);
        this.log.log('Provedor de identidade pronto');
        return;
      } catch (error) {
        const problem = (error as Error).message;
        if (problem !== lastProblem) this.log.warn(`Tentando de novo: ${problem}`);
        lastProblem = problem;
        await sleep(RETRY_MS, undefined, { ref: false });
      }
    }
  }

  /** A senha é conhecida: só com o painel nesta máquina, nunca num endereço público. */
  private async createExamples(siteId: string) {
    const password = env('EXAMPLE_USERS_PASSWORD', '');
    const { hostname } = new URL(env('ADMIN_PUBLIC_URL'));
    if (!password || !['localhost', '127.0.0.1'].includes(hostname)) return;
    await this.users.ensureExamples(siteId, password);
  }

  private async configureEmail() {
    const host = env('SMTP_HOST', '');
    if (!host) return;
    const user = env('SMTP_USER', '');
    await this.keycloak.configureEmail({
      host,
      port: env('SMTP_PORT', '587'),
      from: env('SMTP_FROM'),
      fromDisplayName: env('SITE_NAME', 'OpenLab CMS'),
      starttls: String(env('SMTP_SECURITY', 'starttls') === 'starttls'),
      ssl: String(env('SMTP_SECURITY', 'starttls') === 'ssl'),
      auth: String(!!user),
      ...(user ? { user, password: env('SMTP_PASSWORD') } : {}),
    });
  }

  private async configureGoogle() {
    const clientId = env('GOOGLE_CLIENT_ID', '');
    const clientSecret = env('GOOGLE_CLIENT_SECRET', '');
    await this.keycloak.configureGoogle(
      clientId && clientSecret ? { clientId, clientSecret } : undefined,
    );
  }
}
