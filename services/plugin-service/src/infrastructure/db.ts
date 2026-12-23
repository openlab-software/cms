import { createDb, type Db } from '@cms/service-kit';
import * as schema from './persistence/schema.js';

export const DB = Symbol('PluginDb');
export type PluginDb = Db<typeof schema>;
export const dbProvider = { provide: DB, useFactory: (): PluginDb => createDb(schema) };
export { schema };
