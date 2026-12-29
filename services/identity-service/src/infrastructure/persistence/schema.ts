/**
 * identity-service — pessoas do CMS e o papel de cada uma por site (schema
 * `identity`).
 */
import { index, pgSchema, primaryKey, text, uuid } from 'drizzle-orm/pg-core';
import { audit, oneOf, tstz } from '@cms/db-kit';

export const identity = pgSchema('identity');

/** Do menor para o maior: cada papel inclui os anteriores. */
export const ROLES = ['VIEWER', 'EDITOR', 'PUBLISHER', 'ADMIN'] as const;
export type Role = (typeof ROLES)[number];

/** Senhas e sessões ficam no provedor de identidade; aqui só o que o CMS mostra. */
export const userAccount = identity.table('user_account', {
  /** `sub` do provedor de identidade. */
  id: uuid('id').primaryKey(),
  email: text('email').notNull(),
  name: text('name').notNull(),
  lastLoginAt: tstz('last_login_at'),
  ...audit(),
});

export const siteMembership = identity.table(
  'site_membership',
  {
    siteId: uuid('site_id').notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => userAccount.id),
    role: text('role', { enum: ROLES }).notNull(),
    /** Preenchido ao tirar a pessoa do site; o nome dela continua no histórico. */
    removedAt: tstz('removed_at'),
    ...audit(),
  },
  (table) => [
    primaryKey({ columns: [table.siteId, table.userId] }),
    index('site_membership_user_ix').on(table.userId),
    oneOf('site_membership_role_ck', table.role, ROLES),
  ],
);
