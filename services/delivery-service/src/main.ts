import { bootstrapService } from '@cms/service-kit';
import { AppModule } from './app.module.js';
import { deliveryAccess } from './grpc/access.js';

await bootstrapService({
  name: 'delivery-service',
  module: AppModule,
  grpcPackages: ['cms.delivery.v1'],
  access: () => deliveryAccess,
});
