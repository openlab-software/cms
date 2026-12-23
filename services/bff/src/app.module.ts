import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { AdminController } from './http/admin.controller.js';
import { SiteController } from './http/site.controller.js';
import { ProblemFilter } from './infra/errors.js';

@Module({
  controllers: [SiteController, AdminController],
  providers: [{ provide: APP_FILTER, useClass: ProblemFilter }],
})
export class AppModule {}
