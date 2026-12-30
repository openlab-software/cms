import { defineBlock, type BlockRenderProps } from '@cms/plugin-sdk';
import {
  FilterLinks,
  Filters,
  hrefOf,
  optionsOf,
  safeHref,
  textOf,
  valuesOf,
  type ListData,
} from '@cms/plugin-sdk/ui';
import { BuyButton, discountOf, Price } from '#buy-button';

interface Props {
  heading?: string;
  columns?: number;
  showFilters?: boolean;
  cartPath?: string;
}

/** Vitrine: corredores ao lado, produto grande, preço e compra sempre à mão. */
function ProductList({ props, data, ctx: context }: BlockRenderProps<Props, ListData>) {
  const products = data?.items ?? [];
  return (
    <section className="shop" data-aisles={props.showFilters !== false || undefined}>
      {props.heading && <h2>{props.heading}</h2>}
      {props.showFilters !== false && (
        <div className="shop-aisles">
          <FilterLinks
            name="categoria"
            label="Categorias"
            all="Todos os produtos"
            options={optionsOf(valuesOf(products, 'category'))}
            className="shop-categories"
          />
          <Filters
            fields={[
              { name: 'q', label: 'Buscar', type: 'search' },
              { name: 'ate', label: 'Preço até', type: 'number', min: 0 },
            ]}
            buttonLabel="Aplicar"
          />
        </div>
      )}
      {products.length === 0 && <p className="cms-kit-muted">Nenhum produto por aqui.</p>}
      <ul style={{ ['--cols' as string]: String(Number(props.columns) || 3) }}>
        {products.map((product) => (
          <li key={product.id} data-sold={product.isAvailable === false || undefined}>
            <a href={hrefOf(data, product)}>
              <span className="shop-photo">
                {safeHref(product.imageUrl) && (
                  <img src={safeHref(product.imageUrl)} alt="" loading="lazy" />
                )}
                {discountOf(product) > 0 && <b>−{discountOf(product)}%</b>}
              </span>
              <h3>{textOf(product.title)}</h3>
            </a>
            <Price product={product} locale={context.locale} />
            <BuyButton
              product={product}
              cartPath={props.cartPath}
              isCanvas={context.mode === 'canvas'}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

export default defineBlock<Props, ListData>({
  rendererKey: 'cms.store/product-list',
  component: ProductList,
});
