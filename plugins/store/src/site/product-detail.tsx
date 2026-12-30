import { defineBlock, type BlockRenderProps } from '@cms/plugin-sdk';
import { Prose, safeHref, textOf, type Item } from '@cms/plugin-sdk/ui';
import { BuyButton, Price } from '#buy-button';

interface Props {
  cartPath?: string;
}

function ProductDetail({
  props,
  data: product,
  ctx: context,
}: BlockRenderProps<Props, Item>) {
  if (!product) return null;
  return (
    <article className="shop-product">
      <div className="shop-photo">
        {safeHref(product.imageUrl) && (
          <img src={safeHref(product.imageUrl)} alt={textOf(product.title)} />
        )}
      </div>
      <div className="shop-box">
        <h1>{textOf(product.title)}</h1>
        {textOf(product.summary) && <p>{textOf(product.summary)}</p>}
        <Price product={product} locale={context.locale} />
        <BuyButton
          product={product}
          cartPath={props.cartPath}
          isCanvas={context.mode === 'canvas'}
        />
      </div>
      <Prose text={product.content} />
    </article>
  );
}

export default defineBlock<Props, Item>({
  rendererKey: 'cms.store/product-detail',
  component: ProductDetail,
});
