import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { Access, siteId } from '#infra/access.js';
import { rpc } from '#infra/grpc.js';
import { plain } from '#infra/plain.js';

const roleValue = (role?: string) => `ROLE_${role ?? 'UNSPECIFIED'}`;

/** Pessoas do site e o papel de cada uma. */
@Controller('admin/v1')
export class UsersController {
  /** Nomes para mostrar quem fez cada coisa; sem e-mail, porque todos os papéis leem. */
  @Get('people')
  @Access('VIEWER')
  async people() {
    return plain((await rpc.users().ListPeople({ siteId: siteId() })).people);
  }

  @Get('users')
  @Access('ADMIN')
  async list() {
    return plain((await rpc.users().ListUsers({ siteId: siteId() })).users);
  }

  @Post('users')
  @Access('ADMIN')
  async invite(@Body() body: { email?: string; name?: string; role?: string }) {
    return plain(
      await rpc.users().InviteUser({
        siteId: siteId(),
        email: body?.email ?? '',
        name: body?.name ?? '',
        role: roleValue(body?.role),
      }),
    );
  }

  @Patch('users/:id')
  @Access('ADMIN')
  async changeRole(@Param('id') id: string, @Body() body: { role?: string }) {
    const response = await rpc.users().ChangeUserRole({
      siteId: siteId(),
      userId: id,
      role: roleValue(body?.role),
    });
    return plain(response.user);
  }

  @Delete('users/:id')
  @HttpCode(204)
  @Access('ADMIN')
  async remove(@Param('id') id: string) {
    await rpc.users().RemoveUser({ siteId: siteId(), userId: id });
  }

  @Post('users/:id/password')
  @HttpCode(200)
  @Access('ADMIN')
  async resetPassword(@Param('id') id: string) {
    return plain(
      (await rpc.users().ResetUserPassword({ siteId: siteId(), userId: id })).credential,
    );
  }
}
