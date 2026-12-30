import { defineBlock, type BlockRenderProps } from '@cms/plugin-sdk';
import {
  choices,
  Filters,
  hrefOf,
  money,
  safeHref,
  textOf,
  type ListData,
} from '@cms/plugin-sdk/ui';
import { Measures } from '#measures';

interface Props {
  heading?: string;
  columns?: number;
  showFilters?: boolean;
}
const PURPOSES: Record<string, string> = { VENDA: 'Venda', ALUGUEL: 'Aluguel' };
const KINDS = ['Apartamento', 'Casa', 'Cobertura', 'Terreno', 'Sala comercial'];

function PropertyList({ props, data, ctx: context }: BlockRenderProps<Props, ListData>) {
  const properties = data?.items ?? [];
  return (
    <section className="homes">
      {props.heading && <h2>{props.heading}</h2>}
      {props.showFilters !== false && (
        <Filters
          className="homes-search"
          buttonLabel="Procurar"
          fields={[
            {
              name: 'finalidade',
              label: 'Quero',
              type: 'select',
              options: [
                { value: '', label: 'comprar ou alugar' },
                { value: 'VENDA', label: 'comprar' },
                { value: 'ALUGUEL', label: 'alugar' },
              ],
            },
            {
              name: 'tipo',
              label: 'o imóvel',
              type: 'select',
              options: choices('de qualquer tipo', KINDS),
            },
            { name: 'cidade', label: 'em', type: 'search', placeholder: 'cidade' },
            { name: 'quartos', label: 'com quartos, ao menos', type: 'number', min: 0 },
            { name: 'ate', label: 'por até R$', type: 'number', min: 0 },
          ]}
        />
      )}
      {properties.length === 0 && (
        <p className="cms-kit-muted">Nenhum imóvel com esses filtros.</p>
      )}
      <ul style={{ ['--cols' as string]: String(Number(props.columns) || 3) }}>
        {properties.map((property) => (
          <li key={property.id}>
            <div className="homes-photo">
              {safeHref(property.imageUrl) && (
                <img src={safeHref(property.imageUrl)} alt="" loading="lazy" />
              )}
              <span>{PURPOSES[textOf(property.purpose)]}</span>
            </div>
            <p className="homes-price">
              {money(property.price, context.locale)}
              {property.purpose === 'ALUGUEL' && <small> por mês</small>}
            </p>
            <h3>
              <a href={hrefOf(data, property)}>{textOf(property.title)}</a>
            </h3>
            <p>
              {[property.kind, property.district, property.city]
                .map(textOf)
                .filter(Boolean)
                .join(', ')}
            </p>
            <Measures property={property} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export default defineBlock<Props, ListData>({
  rendererKey: 'cms.real-estate/property-list',
  component: PropertyList,
});
