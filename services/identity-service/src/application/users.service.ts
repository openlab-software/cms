import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, asc, eq, isNull } from 'drizzle-orm';
import {
  currentCall,
  GrpcStatus,
  invalid,
  isUuid,
  notFound,
  precondition,
  rpcError,
  type SignedUser,
} from '@cms/service-kit';
import { DB, schema, type IdentityDb } from '#infrastructure/db.js';
import { Keycloak, type KeycloakUser } from '#infrastructure/keycloak.js';
import { ROLES, type Role } from '#infrastructure/persistence/schema.js';

const { userAccount, siteMembership } = schema;
type Transaction = Parameters<Parameters<IdentityDb['transaction']>[0]>[0];

export interface Member {
  id: string;
  email: string;
  name: string;
  role: Role;
  invitedAt: Date;
  lastLoginAt: Date | null;
}
export interface Credential {
  emailSent: boolean;
  temporaryPassword: string;
}

/** Quem administra vem de ADMIN_EMAIL. */
const EXAMPLES: { email: string; name: string; role: Role }[] = [
  { email: 'leitor@cms.local', name: 'Leitor de exemplo', role: 'VIEWER' },
  { email: 'editor@cms.local', name: 'Editor de exemplo', role: 'EDITOR' },
  { email: 'publicador@cms.local', name: 'Publicador de exemplo', role: 'PUBLISHER' },
];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Injectable()
export class UsersService {
  private readonly log = new Logger('Usuários');

  constructor(
    @Inject(DB) private readonly db: IdentityDb,
    private readonly keycloak: Keycloak,
  ) {}

  /* ---------- a pessoa logada ---------- */

  async sitesOf(userId: string) {
    return this.db
      .select({ siteId: siteMembership.siteId, role: siteMembership.role })
      .from(siteMembership)
      .where(and(eq(siteMembership.userId, userId), isNull(siteMembership.removedAt)))
      .orderBy(asc(siteMembership.createdAt));
  }

  /** Nome e e-mail podem mudar no provedor de identidade: o login atualiza a cópia. */
  async recordLogin({ id, email, name }: SignedUser) {
    const now = new Date();
    await this.db
      .update(userAccount)
      .set({ email, name, lastLoginAt: now, updatedAt: now })
      .where(eq(userAccount.id, id));
  }

  /* ---------- as pessoas de um site ---------- */

  /** O BFF já confere o papel; aqui de novo, porque este serviço distribui acesso. */
  async requireAdmin(siteId: string) {
    const sites = await this.sitesOf(currentCall().user?.id ?? '');
    if (sites.some((site) => site.siteId === siteId && site.role === 'ADMIN')) return;
    throw rpcError(GrpcStatus.PERMISSION_DENIED, 'Só administradores do site');
  }

  async list(siteId: string, userId?: string): Promise<Member[]> {
    return this.db
      .select({
        id: userAccount.id,
        email: userAccount.email,
        name: userAccount.name,
        role: siteMembership.role,
        invitedAt: siteMembership.createdAt,
        lastLoginAt: userAccount.lastLoginAt,
      })
      .from(siteMembership)
      .innerJoin(userAccount, eq(userAccount.id, siteMembership.userId))
      .where(
        and(
          eq(siteMembership.siteId, siteId),
          isNull(siteMembership.removedAt),
          userId ? eq(siteMembership.userId, userId) : undefined,
        ),
      )
      .orderBy(asc(userAccount.name));
  }

  async people(siteId: string) {
    return this.db
      .select({ id: userAccount.id, name: userAccount.name })
      .from(siteMembership)
      .innerJoin(userAccount, eq(userAccount.id, siteMembership.userId))
      .where(eq(siteMembership.siteId, siteId))
      .orderBy(asc(userAccount.name));
  }

  async invite(input: {
    siteId: string;
    email: string;
    name: string;
    role: Role;
    actor?: string;
  }): Promise<{ member: Member; credential: Credential | null }> {
    const email = input.email.trim().toLowerCase();
    if (!EMAIL.test(email)) throw invalid('Informe um e-mail válido');
    const name = input.name.trim();
    if (!name) throw invalid('Informe o nome');
    assertRole(input.role);
    const known = await this.keycloak.findByEmail(email);
    if (known && (await this.list(input.siteId, known.id)).length)
      throw precondition('Esta pessoa já participa do site');
    const person = known ?? (await this.keycloak.create(email, name));
    await this.addMember(input.siteId, person, input.role, input.actor);
    // quem já tinha conta entra como sempre: trocar a senha dela aqui seria tomar a conta
    const credential = known ? null : await this.issueCredential(person.id);
    return { member: await this.member(input.siteId, person.id), credential };
  }

  async changeRole(siteId: string, userId: string, role: Role, actor?: string) {
    assertRole(role);
    await this.db.transaction(async (transaction) => {
      if (role !== 'ADMIN') await this.keepAnAdmin(transaction, siteId, userId);
      const changed = await transaction
        .update(siteMembership)
        .set({ role, updatedAt: new Date(), updatedBy: actor })
        .where(this.activeMember(siteId, userId))
        .returning({ userId: siteMembership.userId });
      if (!changed.length) throw notFound('Usuário');
    });
    this.log.log(`${actor} mudou o papel de ${userId} para ${role} em ${siteId}`);
    return this.member(siteId, userId);
  }

  async remove(siteId: string, userId: string, actor?: string) {
    await this.db.transaction(async (transaction) => {
      await this.keepAnAdmin(transaction, siteId, userId);
      const now = new Date();
      const removed = await transaction
        .update(siteMembership)
        .set({ removedAt: now, updatedAt: now, updatedBy: actor })
        .where(this.activeMember(siteId, userId))
        .returning({ userId: siteMembership.userId });
      if (!removed.length) throw notFound('Usuário');
    });
    this.log.log(`${actor} tirou ${userId} de ${siteId}`);
  }

  async resetPassword(siteId: string, userId: string, actor?: string) {
    await this.member(siteId, userId);
    // a conta é uma só para todos os sites: quem troca a senha entra em todos eles
    const mine = (await this.sitesOf(currentCall().user?.id ?? ''))
      .filter((site) => site.role === 'ADMIN')
      .map((site) => site.siteId);
    const theirs = await this.sitesOf(userId);
    if (!theirs.every((site) => mine.includes(site.siteId)))
      throw precondition(
        'Esta pessoa também participa de um site que você não administra, então ' +
          'só ela pode trocar a própria senha',
      );
    const credential = await this.issueCredential(userId);
    await this.keycloak.endSessions(userId);
    this.log.log(`${actor} gerou uma nova senha para ${userId}`);
    return credential;
  }

  /** Primeiro acesso ao CMS: cria quem administra, se o site ainda não tem ninguém. */
  async ensureFirstAdmin(siteId: string, email: string, password: string) {
    if ((await this.list(siteId)).some((member) => member.role === 'ADMIN')) return;
    const address = email.trim().toLowerCase();
    const person =
      (await this.keycloak.findByEmail(address)) ??
      (await this.keycloak.create(address, 'Administrador'));
    // uma tentativa anterior pode ter parado entre criar a conta e definir a senha
    if (!(await this.keycloak.hasPassword(person.id)))
      await this.keycloak.setTemporaryPassword(person.id, password);
    await this.addMember(siteId, person, 'ADMIN', 'instalação');
    this.log.log('Primeiro administrador criado (ADMIN_EMAIL)');
  }

  /**
   * Uma conta por papel, para experimentar o CMS. Quem já passou pelo site fica como
   * está: mudar o papel ou remover a conta no painel continua valendo ao reiniciar.
   */
  async ensureExamples(siteId: string, password: string) {
    for (const { email, name, role } of EXAMPLES) {
      const [known] = await this.db
        .select({ id: userAccount.id })
        .from(siteMembership)
        .innerJoin(userAccount, eq(userAccount.id, siteMembership.userId))
        .where(and(eq(siteMembership.siteId, siteId), eq(userAccount.email, email)));
      if (known) continue;
      const person =
        (await this.keycloak.findByEmail(email)) ??
        (await this.keycloak.create(email, name));
      if (!(await this.keycloak.hasPassword(person.id)))
        await this.keycloak.setPassword(person.id, password);
      await this.addMember(siteId, person, role, 'instalação');
      this.log.log(`Conta de exemplo criada: ${email} (${role})`);
    }
  }

  /* ---------- internos ---------- */

  private activeMember(siteId: string, userId: string) {
    if (!isUuid(userId)) throw notFound('Usuário');
    return and(
      eq(siteMembership.siteId, siteId),
      eq(siteMembership.userId, userId),
      isNull(siteMembership.removedAt),
    );
  }

  private async member(siteId: string, userId: string): Promise<Member> {
    const [found] = isUuid(userId) ? await this.list(siteId, userId) : [];
    if (!found) throw notFound('Usuário');
    return found;
  }

  private async addMember(
    siteId: string,
    { id, email, name }: KeycloakUser,
    role: Role,
    actor?: string,
  ) {
    const now = new Date();
    await this.db.transaction(async (transaction) => {
      await transaction
        .insert(userAccount)
        .values({ id, email, name, createdBy: actor, updatedBy: actor })
        .onConflictDoUpdate({
          target: userAccount.id,
          set: { email, name, updatedAt: now, updatedBy: actor },
        });
      await transaction
        .insert(siteMembership)
        .values({ siteId, userId: id, role, createdBy: actor, updatedBy: actor })
        .onConflictDoUpdate({
          target: [siteMembership.siteId, siteMembership.userId],
          set: { role, removedAt: null, updatedAt: now, updatedBy: actor },
        });
    });
  }

  private async issueCredential(userId: string): Promise<Credential> {
    if (await this.keycloak.canSendEmail()) {
      try {
        await this.keycloak.emailPasswordLink(userId);
        return { emailSent: true, temporaryPassword: '' };
      } catch {
        this.log.warn('O e-mail não saiu; segue com senha temporária');
      }
    }
    const temporaryPassword = await this.keycloak.setTemporaryPassword(userId);
    return { emailSent: false, temporaryPassword };
  }

  /**
   * Trava os administradores do site: duas saídas ao mesmo tempo não o deixam sem
   * dono.
   */
  private async keepAnAdmin(transaction: Transaction, siteId: string, leaving: string) {
    const admins = await transaction
      .select({ userId: siteMembership.userId })
      .from(siteMembership)
      .where(
        and(
          eq(siteMembership.siteId, siteId),
          eq(siteMembership.role, 'ADMIN'),
          isNull(siteMembership.removedAt),
        ),
      )
      .orderBy(asc(siteMembership.userId))
      .for('update');
    if (admins.length === 1 && admins[0].userId === leaving)
      throw precondition('O site precisa de pelo menos um administrador');
  }
}

function assertRole(role: string): asserts role is Role {
  if (!ROLES.includes(role as Role)) throw invalid('Papel desconhecido');
}
