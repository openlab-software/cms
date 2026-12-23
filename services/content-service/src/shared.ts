export * from '@cms/service-kit';
import { GrpcStatus, rpcError } from '@cms/service-kit';
export const unimplemented = (m: string) => rpcError(GrpcStatus.UNIMPLEMENTED, m);
