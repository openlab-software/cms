// Newsletter com dupla confirmação. Os dados ficam no Postgres, no schema `engagement`:
// são as tabelas do antigo engagement-service, então quem já era inscrito continua.
import { createHash, randomBytes, randomUUID } from 'node:crypto';

const LIST = 'newsletter';
const HOURS_TO_CONFIRM = 48;
const STATUS = { PENDING: 'Falta confirmar', ACTIVE: 'Ativo', UNSUBSCRIBED: 'Saiu' };
const sha256 = (text) => createHash('sha256').update(text).digest('hex');

const TABLES = `
  create schema if not exists engagement;
  create table if not exists engagement.newsletter_list (
    id uuid primary key, site_id uuid not null, code text not null, name text not null,
    double_opt_in boolean not null default true, connection_id uuid,
    external_list_ref text,
    is_active boolean not null default true,
    created_at timestamptz not null default now(), created_by text,
    updated_at timestamptz not null default now(), updated_by text,
    constraint newsletter_list_code_uq unique (site_id, code));
  create table if not exists engagement.subscriber (
    id uuid primary key, site_id uuid not null, email_normalized text not null, name text,
    locale text, created_at timestamptz not null default now(),
    constraint subscriber_email_uq unique (site_id, email_normalized));
  create table if not exists engagement.subscription (
    subscriber_id uuid not null references engagement.subscriber (id),
    list_id uuid not null references engagement.newsletter_list (id),
    status text not null, confirm_token_hash text, confirm_expires_at timestamptz,
    subscribed_at timestamptz, confirmed_at timestamptz, unsubscribed_at timestamptz,
    source_page_id uuid, source_block_id uuid, utm jsonb,
    primary key (subscriber_id, list_id));
  create table if not exists engagement.consent_record (
    id uuid primary key, site_id uuid not null, subject_kind text not null,
    subject_id text not null, purpose text not null, granted boolean not null,
    policy_version text not null, text_shown_hash text not null, ip_hash text,
    user_agent text, recorded_at timestamptz not null default now());`;

export default {
  async start({ sql }) {
    await sql(TABLES);
  },
  actions: {
    async subscribe({ input, siteId, tools }) {
      const email = tools.email(input.email);
      const token = randomBytes(24).toString('base64url');
      // uma instrução só: ou grava a inscrição com o aceite, ou não grava nada
      const changed = await tools.sql(
        `with list as (
           insert into engagement.newsletter_list (id, site_id, code, name, created_by)
           values ($1, $2, $3, 'Newsletter', 'plugin')
           on conflict (site_id, code) do update set code = excluded.code
           returning id),
         person as (
           insert into engagement.subscriber (id, site_id, email_normalized, name, locale)
           values ($4, $2, $5, $6, $7)
           on conflict (site_id, email_normalized) do update
             set name = coalesce(engagement.subscriber.name, excluded.name)
           returning id),
         subscribed as (
           insert into engagement.subscription
             (subscriber_id, list_id, status, confirm_token_hash, confirm_expires_at,
              subscribed_at)
           select person.id, list.id, 'PENDING', $8,
                  now() + make_interval(hours => $9), now()
           from person, list
           on conflict (subscriber_id, list_id) do update
             set status = 'PENDING', confirm_token_hash = excluded.confirm_token_hash,
                 confirm_expires_at = excluded.confirm_expires_at,
                 subscribed_at = excluded.subscribed_at
             where engagement.subscription.status <> 'ACTIVE'
           returning subscriber_id)
         insert into engagement.consent_record
           (id, site_id, subject_kind, subject_id, purpose, granted, policy_version,
            text_shown_hash)
         select $10, $2, 'SUBSCRIBER', subscriber_id::text, 'newsletter', true, 'v1', $11
         from subscribed
         returning id`,
        [
          randomUUID(),
          siteId,
          LIST,
          randomUUID(),
          email,
          tools.text(input.name) || null,
          tools.text(input.locale, 20) || null,
          sha256(token),
          HOURS_TO_CONFIRM,
          randomUUID(),
          sha256(tools.text(input.consentText, 2000)),
        ],
      );
      if (changed.length) {
        const site = (process.env.SITE_PUBLIC_URL ?? '').replace(/\/$/, '');
        const masked = email.replace(/(.).*@/, '$1***@');
        console.log(
          `[cms.newsletter] confirmação de ${masked}: ` +
            `${site}/newsletter/confirmar?token=${token}`,
        );
      }
      // a mesma resposta para todos: não revela quem já estava inscrito
      return { message: 'Quase lá! Confirme a inscrição pelo e-mail.' };
    },
    async confirm({ input, siteId, tools }) {
      const confirmed = await tools.sql(
        `update engagement.subscription
         set status = 'ACTIVE', confirmed_at = now(), confirm_token_hash = null
         from engagement.subscriber person
         where person.id = subscriber_id and person.site_id = $2
           and confirm_token_hash = $1 and status = 'PENDING'
           and confirm_expires_at > now()
         returning subscriber_id`,
        [sha256(input.token), siteId],
      );
      if (!confirmed.length) tools.fail('Link inválido ou expirado');
      return { message: 'Inscrição confirmada!' };
    },
    async 'list-subscribers'({ siteId, tools }) {
      const rows = await tools.sql(
        `select person.id, person.email_normalized as email, person.name, sub.status,
                to_char(sub.confirmed_at at time zone 'America/Sao_Paulo',
                        'DD/MM/YYYY HH24:MI') as confirmed
         from engagement.subscription sub
         join engagement.subscriber person on person.id = sub.subscriber_id
         where person.site_id = $1
         order by sub.subscribed_at desc nulls last
         limit 500`,
        [siteId],
      );
      return {
        columns: ['E-mail', 'Nome', 'Situação', 'Confirmado em'],
        items: rows.map((row) => ({
          id: row.id,
          'E-mail': row.email,
          Nome: row.name ?? '',
          Situação: STATUS[row.status] ?? row.status,
          'Confirmado em': row.confirmed ?? '',
        })),
      };
    },
    async unsubscribe({ input, siteId, tools }) {
      const removed = await tools.sql(
        `update engagement.subscription
         set status = 'UNSUBSCRIBED', unsubscribed_at = now(), confirm_token_hash = null
         from engagement.subscriber person
         where person.id = subscriber_id and person.site_id = $2
           and subscriber_id::text = $1 and status <> 'UNSUBSCRIBED'
         returning subscriber_id`,
        [String(input.id ?? ''), siteId],
      );
      if (!removed.length) tools.fail('Esta pessoa já não está inscrita');
      return { message: 'Pessoa descadastrada' };
    },
  },
};
