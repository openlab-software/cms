import { Module } from '@nestjs/common';
import { AnalyticsService } from './application/analytics.service.js';
import { AnalyticsGrpcController } from './grpc/analytics.controllers.js';
import { dbProvider } from './infrastructure/db.js';

@Module({
  controllers: [AnalyticsGrpcController],
  providers: [dbProvider, AnalyticsService],
})
export class AppModule {}
