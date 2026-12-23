export * from '@cms/service-kit';
import { GrpcStatus, rpcError } from '@cms/service-kit';
export const unimplemented = (message: string) =>
  rpcError(GrpcStatus.UNIMPLEMENTED, message);
