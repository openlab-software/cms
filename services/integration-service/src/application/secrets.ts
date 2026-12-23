import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { Logger } from '@nestjs/common';

/**
 * Segredos das conexões (ainda sem cofre):
 *  - "env:NOME"  → lido da variável de ambiente NOME no momento da chamada;
 *  - "enc:..."   → valor informado no admin, cifrado com AES-256-GCM usando SECRETS_KEY.
 * Em produção, troque por referências do Vault/KMS mantendo esta mesma interface.
 */
const log = new Logger('Secrets');
let warned = false;
function key(): Buffer {
  const secretKey = process.env.SECRETS_KEY;
  if (!secretKey && !warned) {
    log.warn('SECRETS_KEY não definida: usando chave de desenvolvimento');
    warned = true;
  }
  return createHash('sha256')
    .update(secretKey || 'dev-only-change-me')
    .digest();
}

export function sealSecret(plain: string): string {
  if (plain.startsWith('env:') || plain.startsWith('enc:')) return plain;
  const initVector = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), initVector);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return (
    'enc:' +
    Buffer.concat([initVector, cipher.getAuthTag(), encrypted]).toString('base64')
  );
}

export function openSecret(ref: string | undefined | null): string | undefined {
  if (!ref) return undefined;
  if (ref.startsWith('env:')) return process.env[ref.slice(4)];
  if (!ref.startsWith('enc:')) return undefined;
  const buffer = Buffer.from(ref.slice(4), 'base64');
  const decipher = createDecipheriv('aes-256-gcm', key(), buffer.subarray(0, 12));
  decipher.setAuthTag(buffer.subarray(12, 28));
  return Buffer.concat([decipher.update(buffer.subarray(28)), decipher.final()]).toString(
    'utf8',
  );
}

export const maskSecrets = (refs: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(refs).map(([key, value]) => [
      key,
      value.startsWith('env:') ? value : '••••••',
    ]),
  );
