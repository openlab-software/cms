import { defineBlock, type BlockRenderProps } from '@cms/plugin-sdk';
import { CONTACT_FIELDS, PluginForm } from '@cms/plugin-sdk/ui';

interface Props {
  heading?: string;
  text?: string;
}

function LoyaltyClub({ props, ctx: context }: BlockRenderProps<Props>) {
  return (
    <section className="club-card">
      <header>
        <h2>{props.heading || 'Clube de pontos'}</h2>
        {props.text && <p>{props.text}</p>}
      </header>
      <div className="cms-kit">
        <h3>Entrar no clube</h3>
        <PluginForm
          pluginId="cms.loyalty"
          action="join"
          context={context}
          fields={CONTACT_FIELDS.filter(({ name }) => name !== 'phone')}
          buttonLabel="Participar"
        />
      </div>
      <div className="cms-kit">
        <h3>Já participo</h3>
        <PluginForm
          pluginId="cms.loyalty"
          action="balance"
          context={context}
          fields={[{ name: 'code', label: 'Código do clube', isRequired: true }]}
          buttonLabel="Ver meus pontos"
        />
      </div>
    </section>
  );
}

export default defineBlock<Props>({
  rendererKey: 'cms.loyalty/loyalty-club',
  component: LoyaltyClub,
});
