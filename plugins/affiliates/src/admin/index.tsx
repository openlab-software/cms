import {
  defineAdmin,
  OpenItem,
  Photo,
  plural,
  reais,
  State,
  type ItemData,
  type ItemsProps,
} from '@cms/plugin-sdk/admin';
import { listOf, textOf } from '@cms/plugin-sdk/ui';
import './styles.css';

interface Offer {
  store?: string;
  price?: number;
  url?: string;
}
const offersOf = (data: ItemData) =>
  listOf<Offer>(data.offers)
    .filter(({ price }) => Number(price) > 0)
    .sort((left, right) => Number(left.price) - Number(right.price));

/** Régua de preços: cada loja no seu ponto entre a mais barata e a mais cara. */
function Ruler({ offers }: { offers: Offer[] }) {
  if (offers.length === 0) return <p className="plug-muted">Sem oferta com preço.</p>;
  const lowest = Number(offers[0].price);
  const spread = Number(offers[offers.length - 1].price) - lowest;
  return (
    <ol className="aff-ruler plug-list">
      {offers.map((offer, index) => (
        <li key={index} data-best={index === 0 || undefined}>
          <span>{offer.store || 'Loja sem nome'}</span>
          <i
            aria-hidden
            style={{
              ['--at' as string]: spread ? (Number(offer.price) - lowest) / spread : 0,
            }}
          />
          <b className="plug-num">{reais(offer.price)}</b>
        </li>
      ))}
    </ol>
  );
}

const Comparisons = ({ items, onOpen }: ItemsProps) => (
  <ul className="aff-list plug-list">
    {items.map((product) => {
      const offers = offersOf(product);
      const saving = offers.length
        ? Number(offers[offers.length - 1].price) - Number(offers[0].price)
        : 0;
      return (
        <li key={product.id} className="plug-hit">
          <div className="aff-photo">
            <Photo src={product.imageUrl} />
          </div>
          <div className="aff-product">
            <h3>
              <OpenItem item={product} onOpen={onOpen} />
            </h3>
            <p className="plug-muted">
              {plural(offers.length, 'loja', 'lojas')}
              {saving > 0 && `, diferença de ${reais(saving)}`}
            </p>
            <State item={product} />
          </div>
          <Ruler offers={offers} />
        </li>
      );
    })}
  </ul>
);

const Preview = ({ data }: { data: ItemData }) => (
  <div className="aff-preview">
    <strong>{textOf(data.title) || 'Produto comparado'}</strong>
    {!!data.rating && <span>Nota {textOf(data.rating)} de 5</span>}
    <Ruler offers={offersOf(data)} />
    {listOf<Offer>(data.offers).some(({ url }) => !url) && (
      <p role="status">Há oferta sem link: o visitante não consegue abrir a loja.</p>
    )}
  </div>
);

export default defineAdmin({
  collections: {
    'affiliate-products': {
      addLabel: 'Comparar produto',
      emptyMessage: 'Nenhuma comparação ainda. Escolha um produto e junte duas lojas.',
      searchLabel: 'Buscar produto',
      List: Comparisons,
      Preview,
      layout: 'split',
      sections: [
        { title: 'Ofertas', hint: 'O site ordena pelo preço.', fields: ['offers'] },
        { title: 'Produto', fields: ['title', 'category', 'imageUrl'] },
        { title: 'Sua opinião', fields: ['rating', 'summary'] },
      ],
    },
  },
});
