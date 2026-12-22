import { Module } from '@nestjs/common';
import { LifecycleService } from './application/lifecycle.service.js';
import { PluginRegistry } from './application/registry.js';
import { RuntimeService } from './application/runtime.service.js';
import { PluginStoreGrpcController } from './grpc/plugin.controllers.js';
import { dbProvider } from './infrastructure/db.js';

@Module({
  controllers: [PluginStoreGrpcController],
  providers: [dbProvider, PluginRegistry, RuntimeService, LifecycleService],
})
export class AppModule {}
