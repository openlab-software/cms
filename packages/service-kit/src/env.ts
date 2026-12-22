/** Leitura de variáveis de ambiente com valor padrão e falha clara quando obrigatória. */
export function env(name: string, fallback?: string): string {
  const v = process.env[name];
  if (v != null && v !== '') return v;
  if (fallback !== undefined) return fallback;
  throw new Error(`Variável de ambiente obrigatória ausente: ${name}`);
}
export const envInt = (name: string, fallback: number) => Number.parseInt(env(name, String(fallback)), 10);
export const envList = (name: string, fallback = '') =>
  env(name, fallback).split(',').map((s) => s.trim()).filter(Boolean);
