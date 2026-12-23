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
