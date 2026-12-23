/** Normalização de caminhos e rotas com parâmetro (ex.: /cursos/:slug). */
export function normalizePath(path: string): string {
  let normalized = ('/' + (path ?? '').trim()).replace(/\/{2,}/g, '/');
  if (normalized.length > 1) normalized = normalized.replace(/\/$/, '');
  // caminhos preservam o caso informado
  return normalized.toLowerCase() === normalized ? normalized : normalized;
}

export const isPatternPath = (path: string) => /(^|\/):[a-zA-Z_][a-zA-Z0-9_]*/.test(path);

/** Casa um caminho com um padrão; retorna os parâmetros ou null. */
export function matchPattern(
  pattern: string,
  path: string,
): Record<string, string> | null {
  const names: string[] = [];
  const matcher = new RegExp(
    '^' +
      pattern
        .split('/')
        .map((segment) => {
          if (segment.startsWith(':')) {
            names.push(segment.slice(1));
            return '([^/]+)';
          }
          return segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        })
        .join('/') +
      '$',
  );
  const match = matcher.exec(path);
  if (!match) return null;
  return Object.fromEntries(
    names.map((name, i) => [name, decodeURIComponent(match[i + 1])]),
  );
}

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
