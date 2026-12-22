import { Module } from '@nestjs/common';
import { DeliveryService } from './application/delivery.service.js';
import { DeliveryGrpcController } from './grpc/delivery.controller.js';

@Module({ controllers: [DeliveryGrpcController], providers: [DeliveryService] })
export class AppModule {}
