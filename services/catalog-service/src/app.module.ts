import { Module } from '@nestjs/common';
import { CatalogService } from './application/catalog.service.js';
import {
  CollectionGrpcController,
  DataSourceGrpcController,
  ItemGrpcController,
} from './grpc/catalog.controllers.js';
import { dbProvider } from './infrastructure/db.js';

@Module({
  controllers: [CollectionGrpcController, ItemGrpcController, DataSourceGrpcController],
  providers: [dbProvider, CatalogService],
})
export class AppModule {}
