/** Onde um fragmento aparece no site. */
export interface Placement {
  slot?: string; // header, footer ou none
  /** ALL: todas as páginas; PREFIX: só as de `prefixes`; EXCEPT: todas, menos elas. */
  scope?: string;
  /** Endereços: cada um vale para a página e as de dentro dela; "/" é só a inicial. */
  prefixes?: string[];
}

/** O quanto a posição é específica para o endereço; -1 quando não vale nele. */
function rank({ scope, prefixes = [] }: Placement, path: string): number {
  const matching = prefixes.filter(
    (prefix) => path === prefix || path.startsWith(prefix + '/'),
  );
  if (scope === 'PREFIX') return Math.max(-1, ...matching.map((prefix) => prefix.length));
  return scope === 'EXCEPT' && matching.length > 0 ? -1 : 0;
}

/**
 * O cabeçalho ou rodapé de um endereço: o mais específico vence o que vale para todas.
 * `undefined` = nenhum fragmento ocupa essa posição; `null` = existe, mas não aqui.
 */
export function pickForSlot<Item>(
  items: Item[],
  placementOf: (item: Item) => Placement | undefined,
  slot: 'header' | 'footer',
  path: string,
): Item | null | undefined {
  const candidates = items.filter((item) => placementOf(item)?.slot === slot);
  if (candidates.length === 0) return undefined;
  let best: Item | null = null;
  let bestRank = -1;
  for (const item of candidates) {
    const itemRank = rank(placementOf(item)!, path);
    if (itemRank > bestRank) [best, bestRank] = [item, itemRank];
  }
  return best;
}
