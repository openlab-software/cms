/** Normalização de caminhos e rotas com parâmetro (ex.: /cursos/:slug). */
export function normalizePath(p: string): string {
  let s = ('/' + (p ?? '').trim()).replace(/\/{2,}/g, '/');
  if (s.length > 1) s = s.replace(/\/$/, '');
  return s.toLowerCase() === s ? s : s; // caminhos preservam o caso informado
}

export const isPatternPath = (p: string) => /(^|\/):[a-zA-Z_][a-zA-Z0-9_]*/.test(p);

/** Casa um caminho com um padrão; retorna os parâmetros ou null. */
export function matchPattern(pattern: string, path: string): Record<string, string> | null {
  const names: string[] = [];
  const re = new RegExp(
    '^' + pattern.split('/').map((seg) => {
      if (seg.startsWith(':')) { names.push(seg.slice(1)); return '([^/]+)'; }
      return seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }).join('/') + '$',
  );
  const m = re.exec(path);
  if (!m) return null;
  return Object.fromEntries(names.map((n, i) => [n, decodeURIComponent(m[i + 1])]));
}

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
