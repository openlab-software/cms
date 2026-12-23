import { createDb, type Db } from '@cms/service-kit';
import * as schema from './persistence/schema.js';

export const DB = Symbol('MediaDb');
export type MediaDb = Db<typeof schema>;
export const dbProvider = { provide: DB, useFactory: (): MediaDb => createDb(schema) };
export { schema };
