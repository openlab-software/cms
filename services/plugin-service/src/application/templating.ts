/**
 * Placeholders do manifesto: {{settings.x}} e {{secrets.x}} são resolvidos na instalação;
 * {{param.x}} é preservado (resolvido pelo catalog-service a cada requisição).
 */
const WHOLE = /^\{\{\s*(settings|secrets)\.([a-zA-Z0-9_]+)\s*\}\}$/;
const INLINE = /\{\{\s*(settings|secrets)\.([a-zA-Z0-9_]+)\s*\}\}/g;

export interface TemplateContext {
  settings: Record<string, unknown>;
  secrets: Record<string, string>;
}

export function render<T>(value: T, context: TemplateContext): T {
  if (typeof value === 'string') {
    const whole = WHOLE.exec(value);
    if (whole) {
      const value =
        whole[1] === 'settings' ? context.settings[whole[2]] : context.secrets[whole[2]];
      // mantém o tipo (ex.: pageSize numérico)
      return (value === undefined ? '' : value) as T;
    }
    return value.replace(INLINE, (_, scope: string, key: string) => {
      const value = scope === 'settings' ? context.settings[key] : context.secrets[key];
      return value == null ? '' : String(value);
    }) as T;
  }
  if (Array.isArray(value)) return value.map((value) => render(value, context)) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, value]) => [key, render(value, context)]),
    ) as T;
  }
  return value;
}
