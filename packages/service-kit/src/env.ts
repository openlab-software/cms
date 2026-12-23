/** Leitura de variáveis de ambiente com valor padrão e falha clara quando obrigatória. */
export function env(name: string, fallback?: string): string {
  const value = process.env[name];
  if (value != null && value !== '') return value;
  if (fallback !== undefined) return fallback;
  throw new Error(`Variável de ambiente obrigatória ausente: ${name}`);
}
export const envInt = (name: string, fallback: number) =>
  Number.parseInt(env(name, String(fallback)), 10);
export const envList = (name: string, fallback = '') =>
  env(name, fallback)
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
