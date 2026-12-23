import { createDb, type Db } from '@cms/service-kit';
import * as schema from './persistence/schema.js';

export const DB = Symbol('IntegrationDb');
export type IntegrationDb = Db<typeof schema>;
export const dbProvider = {
  provide: DB,
  useFactory: (): IntegrationDb => createDb(schema),
};
export { schema };
