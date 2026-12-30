import { useState } from 'react';
import { defineBlock, type BlockRenderProps } from '@cms/plugin-sdk';
import { CONTACT_FIELDS, money, PluginForm } from '@cms/plugin-sdk/ui';
import { saveCart, setQuantity, totalOf, useCart } from '#cart';

interface Props {
  heading?: string;
  buttonLabel?: string;
  storePath?: string;
  deliveryFee?: number;
}
const SAMPLE = [{ id: 'exemplo', title: 'Produto de exemplo', price: 50, quantity: 2 }];

function StoreCart({ props, ctx: context }: BlockRenderProps<Props>) {
  const isCanvas = context.mode === 'canvas';
  const saved = useCart();
  const lines = isCanvas ? SAMPLE : saved;
  const [message, setMessage] = useState('');
  const fee = Number(props.deliveryFee) || 0;
  if (message)
    return (
      <p role="status" className="cms-kit-done">
        {message}
      </p>
    );
  return (
    <section className="cms-kit shop-cart">
      {props.heading && <h2>{props.heading}</h2>}
      {lines.length === 0 ? (
        <p>
          O carrinho está vazio. <a href={props.storePath || '/loja'}>Ver a loja</a>
        </p>
      ) : (
        <>
          <div className="shop-receipt">
            <ul>
              {lines.map((line) => (
                <li key={line.id}>
                  <span>{line.title}</span>
                  <span className="cms-kit-row">
                    <button
                      type="button"
                      className="cms-kit-choice"
                      aria-label={`Tirar um: ${line.title}`}
                      onClick={() => setQuantity(saved, line.id, line.quantity - 1)}
                    >
                      −
                    </button>
                    <span aria-live="polite">{line.quantity}</span>
                    <button
                      type="button"
                      className="cms-kit-choice"
                      aria-label={`Mais um: ${line.title}`}
                      onClick={() => setQuantity(saved, line.id, line.quantity + 1)}
                    >
                      +
                    </button>
                    <strong>{money(line.price * line.quantity, context.locale)}</strong>
                  </span>
                </li>
              ))}
            </ul>
            {fee > 0 && (
              <p>
                <span>Entrega</span>
                <span>{money(fee, context.locale)}</span>
              </p>
            )}
            <p className="shop-total">
              <span>Total</span>
              <strong>{money(totalOf(lines) + fee, context.locale)}</strong>
            </p>
          </div>
          <PluginForm
            pluginId="cms.store"
            action="place-order"
            context={context}
            buttonLabel={props.buttonLabel || 'Enviar pedido'}
            fields={[
              ...CONTACT_FIELDS,
              {
                name: 'address',
                label: 'Endereço de entrega',
                isRequired: true,
                autoComplete: 'street-address',
              },
              { name: 'note', label: 'Observação', type: 'textarea' },
            ]}
            toInput={(values) => ({
              ...values,
              items: lines.map(({ id, quantity }) => ({ id, quantity })),
            })}
            onDone={(output: { message?: string }) => {
              saveCart([]);
              setMessage(output.message ?? 'Pedido recebido.');
            }}
          />
        </>
      )}
    </section>
  );
}

export default defineBlock<Props>({
  rendererKey: 'cms.store/store-cart',
  component: StoreCart,
});
