import { createDb, type Db } from '@cms/service-kit';
import * as schema from './persistence/schema.js';

export const DB = Symbol('EngagementDb');
export type EngagementDb = Db<typeof schema>;
export const dbProvider = {
  provide: DB,
  useFactory: (): EngagementDb => createDb(schema),
};
export { schema };
