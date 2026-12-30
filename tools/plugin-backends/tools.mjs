// O que os backends de plugin compartilham.
import { randomBytes, randomUUID } from 'node:crypto';
import { status } from '@grpc/grpc-js';
import postgres from 'pg';

const TIME_ZONE = process.env.TIME_ZONE ?? 'America/Sao_Paulo';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
let pool;

export const tools = {
  /** Recusa com um texto que a pessoa lê no site ou no painel. */
  fail(message) {
    throw Object.assign(new Error(message), { code: status.FAILED_PRECONDITION });
  },
  newId: () => randomUUID(),
  /** Código curto para dizer ao telefone: sem 0/O nem 1/I. */
  newCode(length = 6) {
    const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    return Array.from(randomBytes(length), (byte) => letters[byte % 32]).join('');
  },
  text: (value, maximum = 200) =>
    String(value ?? '')
      .trim()
      .slice(0, maximum),
  email(value) {
    const email = String(value ?? '')
      .trim()
      .toLowerCase();
    return EMAIL.test(email) && email.length <= 200
      ? email
      : tools.fail('Confira o e-mail');
  },
  money: (value) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value),
  /** 'AAAA-MM-DD' → 'DD/MM/AAAA', sem passar por fuso. */
  day: (date) => date.split('-').reverse().join('/'),
  /** Data e hora de agora no fuso do site: 'AAAA-MM-DDTHH:MM'. */
  localNow: (after = 0) =>
    new Intl.DateTimeFormat('sv-SE', {
      timeZone: TIME_ZONE,
      dateStyle: 'short',
      timeStyle: 'short',
    })
      .format(new Date(Date.now() + after))
      .replace(' ', 'T'),
  escapeHtml: (value) =>
    String(value ?? '').replace(/[&<>"']/g, (letter) => `&#${letter.charCodeAt(0)};`),
  /** Consulta ao Postgres, para o plugin que tem tabelas próprias. */
  sql(text, values) {
    pool ??= new postgres.Pool({ connectionString: process.env.DATABASE_URL, max: 4 });
    return pool.query(text, values).then(({ rows }) => rows);
  },
};
