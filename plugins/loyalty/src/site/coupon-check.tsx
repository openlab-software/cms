import { useState } from 'react';
import { defineBlock, type BlockRenderProps } from '@cms/plugin-sdk';
import { PluginForm } from '@cms/plugin-sdk/ui';

interface Props {
  heading?: string;
}

function CouponCheck({ props, ctx: context }: BlockRenderProps<Props>) {
  const [message, setMessage] = useState('');
  return (
    <section className="cms-kit club-coupon">
      {props.heading && <h2>{props.heading}</h2>}
      <PluginForm
        pluginId="cms.loyalty"
        action="check-coupon"
        context={context}
        fields={[
          { name: 'code', label: 'Cupom', isRequired: true },
          {
            name: 'amount',
            label: 'Valor da compra (R$)',
            type: 'number',
            min: 0,
            isRequired: true,
          },
        ]}
        toInput={(values) => ({ ...values, amount: Number(values.amount) })}
        buttonLabel="Conferir"
        onDone={(output: { message?: string }) => setMessage(output.message ?? '')}
      />
      <p role="status">{message}</p>
    </section>
  );
}

export default defineBlock<Props>({
  rendererKey: 'cms.loyalty/coupon-check',
  component: CouponCheck,
});
