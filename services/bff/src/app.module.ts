import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { AdminController } from './http/admin.controller.js';
import { AuthController } from './http/auth.controller.js';
import { SiteController } from './http/site.controller.js';
import { UsersController } from './http/users.controller.js';
import { AccessGuard, CallInterceptor } from './infra/access.js';
import { ProblemFilter } from './infra/errors.js';
import { OidcClient } from './infra/oidc.js';
import { Sessions } from './infra/sessions.js';

@Module({
  controllers: [SiteController, AuthController, UsersController, AdminController],
  providers: [
    OidcClient,
    Sessions,
    { provide: APP_FILTER, useClass: ProblemFilter },
    { provide: APP_GUARD, useClass: AccessGuard },
    { provide: APP_INTERCEPTOR, useClass: CallInterceptor },
  ],
})
export class AppModule {}
