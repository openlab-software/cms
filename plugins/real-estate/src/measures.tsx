import { textOf, type Item } from '@cms/plugin-sdk/ui';

const MEASURES = [
  ['area', 'm²', 'm²'],
  ['bedrooms', 'quarto', 'quartos'],
  ['bathrooms', 'banheiro', 'banheiros'],
  ['parking', 'vaga', 'vagas'],
] as const;

/** Medidas do imóvel como numa planta: o número grande e a unidade embaixo. */
export function Measures({ property }: { property: Item }) {
  const known = MEASURES.filter(([field]) => Number(property[field]) > 0);
  if (known.length === 0) return null;
  return (
    <ul className="homes-measures">
      {known.map(([field, one, many]) => (
        <li key={field}>
          <b>{textOf(property[field])}</b> {Number(property[field]) === 1 ? one : many}
        </li>
      ))}
    </ul>
  );
}
