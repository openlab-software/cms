import {
  defineAdmin,
  numberOf,
  OpenItem,
  Photo,
  plural,
  reais,
  State,
  type ItemData,
  type ItemsProps,
  type RowsProps,
} from '@cms/plugin-sdk/admin';
import { textOf } from '@cms/plugin-sdk/ui';
import './styles.css';

const discountOf = (data: ItemData) => {
  const [price, old] = [numberOf(data.price), numberOf(data.oldPrice)];
  return old > price ? Math.round((1 - price / old) * 100) : 0;
};

/** Tabela de preços: comparar valores e ver o que está esgotado. */
const Prices = ({ items, onOpen }: ItemsProps) => (
  <div className="store-scroll">
    <table className="store-prices">
      <thead>
        <tr>
          <th>Produto</th>
          <th>Categoria</th>
          <th className="store-number">Preço</th>
          <th className="store-number">Desconto</th>
          <th>Venda</th>
          <th>No site</th>
        </tr>
      </thead>
      <tbody>
        {items.map((product) => (
          <tr key={product.id}>
            <td>
              <span className="store-thumb">
                <Photo src={product.imageUrl} missing="—" />
              </span>
              <OpenItem item={product} onOpen={onOpen} />
            </td>
            <td>{textOf(product.category) || '—'}</td>
            <td className="store-number">
              {discountOf(product) > 0 && <s>{reais(product.oldPrice)}</s>}{' '}
              <b>{reais(product.price)}</b>
            </td>
            <td className="store-number">
              {discountOf(product) > 0 ? (
                <span className="store-off">{discountOf(product)}%</span>
              ) : (
                '—'
              )}
            </td>
            <td>{product.isAvailable === false ? 'Esgotado' : 'Disponível'}</td>
            <td>
              <State item={product} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const Preview = ({ data }: { data: ItemData }) => (
  <div className="store-label">
    <div className="store-label-photo">
      <Photo src={data.imageUrl} />
    </div>
    <span>{textOf(data.title) || 'Nome do produto'}</span>
    <strong>{reais(data.price)}</strong>
    {discountOf(data) > 0 && (
      <span>
        <s>{reais(data.oldPrice)}</s>, {discountOf(data)}% de desconto
      </span>
    )}
    {numberOf(data.oldPrice) > 0 && discountOf(data) === 0 && (
      <span>O preço antigo não é maior que o atual: o desconto não aparece.</span>
    )}
    {data.isAvailable === false && <span>Aparece como esgotado.</span>}
  </div>
);

const STAGES = [
  { status: 'Novo', title: 'A confirmar', keys: ['confirm-order', 'cancel-order'] },
  { status: 'Confirmado', title: 'A enviar', keys: ['ship-order', 'cancel-order'] },
  { status: 'Enviado', title: 'Enviados', keys: [] },
];
/** Balcão: cada pedido anda da esquerda para a direita. */
function Orders({ rows, actions }: RowsProps) {
  const cancelled = rows.filter((row) => row.Situação === 'Cancelado');
  return (
    <>
      <div className="store-counter">
        {STAGES.map(({ status, title, keys }) => {
          const orders = rows.filter((row) => row.Situação === status);
          return (
            <section key={status}>
              <h2>
                {title} <span className="plug-num">{orders.length}</span>
              </h2>
              {orders.length === 0 && <p className="plug-muted">Nenhum pedido.</p>}
              {orders.map((order) => (
                <article key={textOf(order.id)}>
                  <header>
                    <b>{textOf(order.Pedido)}</b>
                    <b className="plug-num">{textOf(order.Total)}</b>
                  </header>
                  <p>{textOf(order.Itens)}</p>
                  <p className="plug-muted">
                    {textOf(order.Cliente)}
                    <br />
                    {textOf(order.Entrega)}
                    <br />
                    {textOf(order.Data)}
                  </p>
                  {keys.length > 0 && actions(order, keys)}
                </article>
              ))}
            </section>
          );
        })}
      </div>
      {cancelled.length > 0 && (
        <details className="store-cancelled">
          <summary>
            {plural(cancelled.length, 'pedido cancelado', 'pedidos cancelados')}
          </summary>
          <ul>
            {cancelled.map((order) => (
              <li key={textOf(order.id)}>
                {textOf(order.Pedido)}, {textOf(order.Total)}: {textOf(order.Cliente)}
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

export default defineAdmin({
  collections: {
    'store-products': {
      addLabel: 'Novo produto',
      emptyMessage: 'A vitrine está vazia. Cadastre o primeiro produto.',
      searchLabel: 'Buscar produto',
      List: Prices,
      Preview,
      layout: 'desk',
      sections: [
        { title: 'Produto', fields: ['title', 'category', 'summary', 'content'] },
        {
          title: 'Preço e venda',
          isAside: true,
          fields: ['price', 'oldPrice', 'isAvailable'],
        },
        { title: 'Imagem', isAside: true, fields: ['imageUrl'] },
      ],
    },
  },
  views: { 'list-orders': Orders },
});
