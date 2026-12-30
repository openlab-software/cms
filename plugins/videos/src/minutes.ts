/** "12,5 min": a duração como se escreve no idioma da página. */
export const minutesOf = (value: unknown, locale: string) =>
  `${(Number(value) || 0).toLocaleString(locale)} min`;
