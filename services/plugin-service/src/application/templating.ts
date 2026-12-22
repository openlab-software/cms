/**
 * Placeholders do manifesto: {{settings.x}} e {{secrets.x}} são resolvidos na instalação;
 * {{param.x}} é preservado (resolvido pelo catalog-service a cada requisição).
 */
const WHOLE = /^\{\{\s*(settings|secrets)\.([a-zA-Z0-9_]+)\s*\}\}$/;
const INLINE = /\{\{\s*(settings|secrets)\.([a-zA-Z0-9_]+)\s*\}\}/g;

export interface TemplateContext { settings: Record<string, unknown>; secrets: Record<string, string> }

export function render<T>(value: T, ctx: TemplateContext): T {
  if (typeof value === 'string') {
    const whole = WHOLE.exec(value);
    if (whole) {
      const v = whole[1] === 'settings' ? ctx.settings[whole[2]] : ctx.secrets[whole[2]];
      return (v === undefined ? '' : v) as T; // mantém o tipo (ex.: pageSize numérico)
    }
    return value.replace(INLINE, (_, scope: string, key: string) => {
      const v = scope === 'settings' ? ctx.settings[key] : ctx.secrets[key];
      return v == null ? '' : String(v);
    }) as T;
  }
  if (Array.isArray(value)) return value.map((v) => render(v, ctx)) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, render(v, ctx)])) as T;
  }
  return value;
}
