import { Module } from '@nestjs/common';
import { NewsletterService } from './application/newsletter.service.js';
import { NewsletterGrpcController } from './grpc/engagement.controllers.js';
import { dbProvider } from './infrastructure/db.js';

@Module({
  controllers: [NewsletterGrpcController],
  providers: [dbProvider, NewsletterService],
})
export class AppModule {}
