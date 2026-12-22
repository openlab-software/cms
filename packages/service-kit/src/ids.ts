import { v7 } from 'uuid';
/** IDs UUIDv7 gerados na aplicação (ordenáveis por tempo). */
export const newId = (): string => v7();
