import { Module } from '@nestjs/common';
import { MediaService } from './application/media.service.js';
import { AssetGrpcController } from './grpc/media.controllers.js';
import { dbProvider } from './infrastructure/db.js';

@Module({ controllers: [AssetGrpcController], providers: [dbProvider, MediaService] })
export class AppModule {}
