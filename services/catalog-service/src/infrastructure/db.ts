import { createDb, type Db } from '@cms/service-kit';
import * as schema from './persistence/schema.js';

export const DB = Symbol('CatalogDb');
export type CatalogDb = Db<typeof schema>;
export const dbProvider = { provide: DB, useFactory: (): CatalogDb => createDb(schema) };
export { schema };
