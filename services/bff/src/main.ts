import { bootstrapService } from '@cms/service-kit';
import { AppModule } from './app.module.js';

// BFF: única porta HTTP do backend. Sem servidor gRPC próprio; chama os serviços internos
// por gRPC.
await bootstrapService({ name: 'bff', module: AppModule, cors: true });
