import { defineBlock, type BlockRenderProps } from '@cms/plugin-sdk';
import {
  CONTACT_FIELDS,
  listOf,
  money,
  PluginForm,
  Prose,
  safeHref,
  textOf,
  type Item,
} from '@cms/plugin-sdk/ui';
import { Measures } from '#measures';

interface Props {
  formHeading?: string;
}

function PropertyDetail({
  props,
  data: property,
  ctx: context,
}: BlockRenderProps<Props, Item>) {
  if (!property) return null;
  const isRent = property.purpose === 'ALUGUEL';
  const album = [
    { imageUrl: textOf(property.imageUrl), alt: textOf(property.title) },
    ...listOf<{ imageUrl?: string; alt?: string }>(property.gallery),
  ].filter(({ imageUrl }) => safeHref(imageUrl));
  return (
    <article className="homes-page">
      <header>
        <div>
          <h1>{textOf(property.title)}</h1>
          <p>
            {[property.kind, property.district, property.city]
              .map(textOf)
              .filter(Boolean)
              .join(', ')}
          </p>
        </div>
        <p className="homes-price">
          {money(property.price, context.locale)}
          {isRent && <small> por mês</small>}
          {!!property.condoFee && (
            <small className="homes-condo">
              mais {money(property.condoFee, context.locale)} de condomínio
            </small>
          )}
        </p>
      </header>
      <div className="homes-album">
        {album.map((photo, index) => (
          <img
            key={index}
            src={safeHref(photo.imageUrl)}
            alt={photo.alt ?? ''}
            loading={index ? 'lazy' : undefined}
          />
        ))}
      </div>
      <Measures property={property} />
      <div className="homes-about">
        <div>
          <Prose text={property.content} />
          {textOf(property.reference) && (
            <p className="cms-kit-muted">Código {textOf(property.reference)}</p>
          )}
        </div>
        <div className="cms-kit homes-contact">
          <h2>{props.formHeading || 'Quero saber mais'}</h2>
          <PluginForm
            pluginId="cms.real-estate"
            action="contact"
            context={context}
            fields={[
              ...CONTACT_FIELDS,
              { name: 'message', label: 'Mensagem', type: 'textarea' },
            ]}
            toInput={(values) => ({ ...values, property: property.id })}
            buttonLabel="Falar com um corretor"
          />
        </div>
      </div>
    </article>
  );
}

export default defineBlock<Props, Item>({
  rendererKey: 'cms.real-estate/property-detail',
  component: PropertyDetail,
});
