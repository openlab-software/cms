import { createDb, type Db } from '@cms/service-kit';
import * as schema from './persistence/schema.js';

export const DB = Symbol('AnalyticsDb');
export type AnalyticsDb = Db<typeof schema>;
export const dbProvider = {
  provide: DB,
  useFactory: (): AnalyticsDb => createDb(schema),
};
export { schema };
