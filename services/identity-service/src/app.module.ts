import { Module } from '@nestjs/common';
import { SetupService } from './application/setup.service.js';
import { UsersService } from './application/users.service.js';
import { AccessGrpcController, UserGrpcController } from './grpc/identity.controllers.js';
import { dbProvider } from './infrastructure/db.js';
import { Keycloak } from './infrastructure/keycloak.js';

@Module({
  controllers: [AccessGrpcController, UserGrpcController],
  providers: [dbProvider, Keycloak, UsersService, SetupService],
})
export class AppModule {}
