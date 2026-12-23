/**
 * Cor com opacidade, como o helper do OpenLab UI. Fica fora do .css.ts porque o
 * vanilla-extract não exporta funções.
 */
export const alpha = (color: string, percent: number) =>
  `color-mix(in oklch, ${color} ${percent}%, transparent)`;
