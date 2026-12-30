import { defineBlock, type BlockRenderProps } from '@cms/plugin-sdk';
import {
  choices,
  Filters,
  listOf,
  money,
  safeHref,
  textOf,
  valuesOf,
  type ListData,
} from '@cms/plugin-sdk/ui';

interface Props {
  heading?: string;
  showFilters?: boolean;
  disclosure?: string;
}
interface Offer {
  store: string;
  price: number;
  url: string;
}

function comparedTo(offers: Offer[], index: number, locale: string) {
  if (offers.length === 1) return 'Ver na loja';
  if (index === 0) return 'Menor preço';
  return `${money(offers[index].price - offers[0].price, locale)} a mais`;
}

function AffiliateList({ props, data, ctx: context }: BlockRenderProps<Props, ListData>) {
  const products = data?.items ?? [];
  return (
    <section className="compare">
      {props.heading && <h2>{props.heading}</h2>}
      {props.disclosure && <p className="cms-kit-muted">{props.disclosure}</p>}
      {props.showFilters !== false && (
        <Filters
          fields={[
            { name: 'q', label: 'O que você procura?', type: 'search' },
            {
              name: 'categoria',
              label: 'Categoria',
              type: 'select',
              options: choices('Todas', valuesOf(products, 'category')),
            },
          ]}
          buttonLabel="Comparar"
        />
      )}
      {products.length === 0 && (
        <p className="cms-kit-muted">Nenhuma indicação por aqui.</p>
      )}
      {products.map((product) => {
        const offers = [...listOf<Offer>(product.offers)].sort(
          (left, right) => left.price - right.price,
        );
        return (
          <article key={product.id}>
            <div className="compare-product">
              {safeHref(product.imageUrl) && (
                <img src={safeHref(product.imageUrl)} alt="" loading="lazy" />
              )}
              <div>
                <h3>{textOf(product.title)}</h3>
                {!!product.rating && (
                  <p className="compare-rating">
                    <strong>{textOf(product.rating)}</strong> de 5 na nossa avaliação
                  </p>
                )}
                {textOf(product.summary) && <p>{textOf(product.summary)}</p>}
              </div>
            </div>
            <ol>
              {offers.map((offer, index) => (
                <li key={index}>
                  <a
                    href={safeHref(offer.url)}
                    target="_blank"
                    rel="sponsored nofollow noopener"
                  >
                    <span>{offer.store}</span>
                    <strong>{money(offer.price, context.locale)}</strong>
                    <small>{comparedTo(offers, index, context.locale)}</small>
                  </a>
                </li>
              ))}
            </ol>
          </article>
        );
      })}
    </section>
  );
}

export default defineBlock<Props, ListData>({
  rendererKey: 'cms.affiliates/affiliate-list',
  component: AffiliateList,
});
