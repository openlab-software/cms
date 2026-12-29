/** Texto sem acentos e em minúsculas, para comparar e buscar. */
export const plain = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** "Sobre nós" → "sobre-nos". */
export const slugify = (text: string) =>
  plain(text)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
/** Aceita um endereço colado inteiro ou sem a barra e devolve só o caminho: "https://site.com/a?b" → "/a?b". */
export const toPath = (typed: string) => {
  const path = typed.trim().replace(/^https?:\/\/[^/?#]+/i, '');
  return !path || path.startsWith('/') ? path || (typed.trim() ? '/' : '') : `/${path}`;
};

const DAY = 86_400_000;
const relative = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' });
export const fullDate = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { dateStyle: 'long', timeStyle: 'short' });
/** "há 5 minutos", "ontem"; depois de uma semana, a data. */
export const timeAgo = (iso: string) => {
  const elapsed = Date.now() - new Date(iso).getTime();
  if (elapsed < 60_000) return 'agora';
  if (elapsed < 3_600_000)
    return relative.format(-Math.floor(elapsed / 60_000), 'minute');
  if (elapsed < DAY) return relative.format(-Math.floor(elapsed / 3_600_000), 'hour');
  if (elapsed < 7 * DAY) return relative.format(-Math.floor(elapsed / DAY), 'day');
  const date = new Date(iso);
  const isThisYear = date.getFullYear() === new Date().getFullYear();
  const day = date.toLocaleDateString('pt-BR', {
    day: 'numeric',
    month: 'short',
    year: isThisYear ? undefined : 'numeric',
  });
  return `em ${day}`;
};
