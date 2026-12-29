import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import {
  currentCall,
  GrpcStatus,
  rpcError,
  toTimestamp,
  type SignedUser,
} from '@cms/service-kit';
import { UsersService, type Member } from '#application/users.service.js';
import type { Role } from '#infrastructure/persistence/schema.js';

interface SiteRequest {
  siteId: string;
  actor?: { id: string };
}
interface UserRequest extends SiteRequest {
  userId: string;
}

const roleOf = (role: string) => role.replace(/^ROLE_/, '') as Role;
const signedUser = (): SignedUser => {
  const { user } = currentCall();
  if (!user) throw rpcError(GrpcStatus.UNAUTHENTICATED, 'Ninguém está logado');
  return user;
};
const userMessage = (member: Member) => ({
  ...member,
  role: `ROLE_${member.role}`,
  invitedAt: toTimestamp(member.invitedAt),
  lastLoginAt: toTimestamp(member.lastLoginAt),
});

@Controller()
export class AccessGrpcController {
  constructor(private readonly users: UsersService) {}

  @GrpcMethod('AccessService', 'ListMySites')
  async sites() {
    const sites = await this.users.sitesOf(signedUser().id);
    return {
      sites: sites.map(({ siteId, role }) => ({ siteId, role: `ROLE_${role}` })),
    };
  }

  @GrpcMethod('AccessService', 'RecordLogin')
  async login() {
    await this.users.recordLogin(signedUser());
    return {};
  }
}

@Controller()
export class UserGrpcController {
  constructor(private readonly users: UsersService) {}

  @GrpcMethod('UserService', 'ListUsers')
  async list({ siteId }: SiteRequest) {
    await this.users.requireAdmin(siteId);
    return { users: (await this.users.list(siteId)).map(userMessage) };
  }

  @GrpcMethod('UserService', 'InviteUser')
  async invite(request: SiteRequest & { email: string; name: string; role: string }) {
    await this.users.requireAdmin(request.siteId);
    const { member, credential } = await this.users.invite({
      siteId: request.siteId,
      email: request.email,
      name: request.name,
      role: roleOf(request.role),
      actor: request.actor?.id,
    });
    return { user: userMessage(member), credential };
  }

  @GrpcMethod('UserService', 'ChangeUserRole')
  async changeRole({ siteId, userId, role, actor }: UserRequest & { role: string }) {
    await this.users.requireAdmin(siteId);
    const member = await this.users.changeRole(siteId, userId, roleOf(role), actor?.id);
    return { user: userMessage(member) };
  }

  @GrpcMethod('UserService', 'RemoveUser')
  async remove({ siteId, userId, actor }: UserRequest) {
    await this.users.requireAdmin(siteId);
    await this.users.remove(siteId, userId, actor?.id);
    return {};
  }

  @GrpcMethod('UserService', 'ResetUserPassword')
  async resetPassword({ siteId, userId, actor }: UserRequest) {
    await this.users.requireAdmin(siteId);
    return { credential: await this.users.resetPassword(siteId, userId, actor?.id) };
  }

  @GrpcMethod('UserService', 'ListPeople')
  async people({ siteId }: SiteRequest) {
    return { people: await this.users.people(siteId) };
  }
}
