import {
  createCipheriv,
  createDecipheriv,
  createHash,
  hkdfSync,
  randomBytes,
} from 'node:crypto';
import {
  Injectable,
  ServiceUnavailableException,
  type OnModuleInit,
} from '@nestjs/common';
import { getRedis, verifyUserToken, type SignedUser } from '@cms/service-kit';
import type { Redis } from 'ioredis';
import { OidcClient, type TokenSet } from './oidc.js';

/** Vida máxima da sessão, igual à do provedor de identidade (ssoSessionMaxLifespan). */
const MAX_SECONDS = 12 * 60 * 60;
const REFRESH_MARGIN_SECONDS = 30;

export interface Session extends TokenSet {
  user: SignedUser;
  /** Validade do token de acesso, em segundos. */
  expiresAt: number;
  startedAt: number;
}

const nowInSeconds = () => Math.floor(Date.now() / 1000);

/*
 * O navegador só tem um identificador aleatório. O Redis guarda o resumo dele como
 * chave e
 * os tokens cifrados com uma chave tirada do próprio identificador: quem lê o Redis não
 * consegue usar os tokens nem se passar por ninguém.
 */
const redisKey = (id: string) =>
  `bff:session:${createHash('sha256').update(id).digest('hex')}`;
const cipherKey = (id: string) =>
  Buffer.from(hkdfSync('sha256', id, '', 'cms-session', 32));

function seal(id: string, value: unknown): string {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', cipherKey(id), nonce);
  const body = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), body]).toString('base64');
}
function open<T>(id: string, sealed: string): T {
  const bytes = Buffer.from(sealed, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', cipherKey(id), bytes.subarray(0, 12));
  decipher.setAuthTag(bytes.subarray(12, 28));
  const body = Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]);
  return JSON.parse(body.toString()) as T;
}

@Injectable()
export class Sessions implements OnModuleInit {
  /** Várias requisições juntas renovam o token uma vez só. */
  private readonly refreshing = new Map<string, Promise<Session | null>>();

  constructor(private readonly oidc: OidcClient) {}

  /** Abre a conexão já na subida: sem isto, o primeiro login encontra o Redis fechado. */
  onModuleInit() {
    getRedis();
  }

  /** Sem Redis ninguém está "deslogado": o erro diz que o serviço está fora. */
  private async redis<T>(run: (redis: Redis) => Promise<T>): Promise<T> {
    const redis = getRedis();
    try {
      if (!redis) throw new Error('REDIS_URL ausente');
      return await run(redis);
    } catch (error) {
      throw new ServiceUnavailableException(
        `As sessões estão fora do ar: ${(error as Error).message}`,
      );
    }
  }

  /**
   * Guarda por pouco tempo algo que só quem tem o identificador lê (o login em
   * curso).
   */
  async keep(
    value: unknown,
    seconds: number,
    id = randomBytes(32).toString('base64url'),
  ) {
    const sealed = seal(id, value);
    await this.redis((redis) => redis.set(redisKey(id), sealed, 'EX', seconds));
    return id;
  }

  /** Lê e apaga: cada login em curso só vale uma vez. */
  async take<T>(id: string): Promise<T | null> {
    const sealed = await this.redis((redis) => redis.getdel(redisKey(id)));
    return sealed ? open<T>(id, sealed) : null;
  }

  async start(tokens: TokenSet): Promise<string> {
    const { user, expiresAt } = await verifyUserToken(tokens.accessToken);
    const session: Session = { ...tokens, user, expiresAt, startedAt: nowInSeconds() };
    return this.keep(session, MAX_SECONDS);
  }

  async find(id: string): Promise<Session | null> {
    const sealed = await this.redis((redis) => redis.get(redisKey(id)));
    if (!sealed) return null;
    const session = open<Session>(id, sealed);
    if (session.expiresAt - nowInSeconds() > REFRESH_MARGIN_SECONDS) return session;
    let renewal = this.refreshing.get(id);
    if (!renewal) {
      renewal = this.refresh(id, session).finally(() => this.refreshing.delete(id));
      this.refreshing.set(id, renewal);
    }
    return renewal;
  }

  async end(id: string) {
    await this.redis((redis) => redis.del(redisKey(id)));
  }

  private async refresh(id: string, session: Session): Promise<Session | null> {
    const left = session.startedAt + MAX_SECONDS - nowInSeconds();
    const tokens = left > 0 ? await this.oidc.refresh(session.refreshToken) : null;
    if (!tokens) {
      // conta desativada, senha trocada ou sessão encerrada no provedor de identidade
      await this.end(id);
      return null;
    }
    const { user, expiresAt } = await verifyUserToken(tokens.accessToken);
    const renewed = { ...session, ...tokens, user, expiresAt };
    // XX: se a pessoa saiu durante a renovação, a sessão não volta
    const sealed = seal(id, renewed);
    await this.redis((redis) => redis.set(redisKey(id), sealed, 'EX', left, 'XX'));
    return renewed;
  }
}
