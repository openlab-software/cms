import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { Logger } from '@nestjs/common';

/**
 * Segredos das conexões no MVP (sem cofre):
 *  - "env:NOME"  → lido da variável de ambiente NOME no momento da chamada;
 *  - "enc:..."   → valor informado no admin, cifrado com AES-256-GCM usando SECRETS_KEY.
 * Em produção, troque por referências do Vault/KMS mantendo esta mesma interface.
 */
const log = new Logger('Secrets');
let warned = false;
function key(): Buffer {
  const k = process.env.SECRETS_KEY;
  if (!k && !warned) { log.warn('SECRETS_KEY não definida: usando chave de desenvolvimento'); warned = true; }
  return createHash('sha256').update(k || 'dev-only-change-me').digest();
}

export function sealSecret(plain: string): string {
  if (plain.startsWith('env:') || plain.startsWith('enc:')) return plain;
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return `enc:${Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64')}`;
}

export function openSecret(ref: string | undefined | null): string | undefined {
  if (!ref) return undefined;
  if (ref.startsWith('env:')) return process.env[ref.slice(4)];
  if (!ref.startsWith('enc:')) return undefined;
  const buf = Buffer.from(ref.slice(4), 'base64');
  const d = createDecipheriv('aes-256-gcm', key(), buf.subarray(0, 12));
  d.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8');
}

export const maskSecrets = (refs: Record<string, string>) =>
  Object.fromEntries(Object.entries(refs).map(([k, v]) => [k, v.startsWith('env:') ? v : '••••••']));
