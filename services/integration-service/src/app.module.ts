import { Module } from '@nestjs/common';
import { IntegrationService } from './application/integration.service.js';
import {
  CollectionSourceGrpcController,
  ConnectionGrpcController,
  ConnectorGrpcController,
  MappingGrpcController,
} from './grpc/integration.controllers.js';
import { dbProvider } from './infrastructure/db.js';

@Module({
  controllers: [
    ConnectorGrpcController,
    ConnectionGrpcController,
    MappingGrpcController,
    CollectionSourceGrpcController,
  ],
  providers: [dbProvider, IntegrationService],
})
export class AppModule {}
