import { createDb, type Db } from '@cms/service-kit';
import * as schema from './persistence/schema.js';

export const DB = Symbol('IdentityDb');
export type IdentityDb = Db<typeof schema>;
export const dbProvider = {
  provide: DB,
  useFactory: (): IdentityDb => createDb(schema),
};
export { schema };
