import { money, textOf, type Item } from '@cms/plugin-sdk/ui';
import { addToCart, useCart } from '#cart';

/** Desconto em porcentagem, ou zero. */
export function discountOf({ price, oldPrice }: Item) {
  const [now, before] = [Number(price) || 0, Number(oldPrice) || 0];
  return before > now ? Math.round((1 - now / before) * 100) : 0;
}

export function Price({ product, locale }: { product: Item; locale: string }) {
  const { price, oldPrice } = product;
  return (
    <p className="shop-price">
      {Number(oldPrice) > Number(price) && (
        <s className="cms-kit-muted">{money(oldPrice, locale)}</s>
      )}{' '}
      {money(price, locale)}
    </p>
  );
}

export function BuyButton({
  product,
  cartPath,
  isCanvas,
}: {
  product: Item;
  cartPath?: string;
  isCanvas: boolean;
}) {
  const lines = useCart();
  const quantity = lines.find(({ id }) => id === product.id)?.quantity ?? 0;
  if (product.isAvailable === false) return <p className="cms-kit-muted">Esgotado</p>;
  return (
    <div className="shop-buy">
      <button
        type="button"
        className="cms-button"
        aria-label={`Adicionar ao carrinho: ${textOf(product.title)}`}
        onClick={() => !isCanvas && addToCart(lines, product)}
      >
        Adicionar ao carrinho
      </button>
      <span role="status">
        {quantity > 0 && <a href={cartPath || '/carrinho'}>{quantity} no carrinho</a>}
      </span>
    </div>
  );
}
