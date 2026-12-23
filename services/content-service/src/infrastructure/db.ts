import { createDb, type Db } from '@cms/service-kit';
import * as schema from './persistence/schema.js';

export const DB = Symbol('ContentDb');
export type ContentDb = Db<typeof schema>;
export const dbProvider = { provide: DB, useFactory: (): ContentDb => createDb(schema) };
export { schema };
