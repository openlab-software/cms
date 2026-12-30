import {
  defineAdmin,
  groupBy,
  numberOf,
  OpenItem,
  Photo,
  reais,
  State,
  type ItemData,
  type ItemsProps,
} from '@cms/plugin-sdk/admin';
import { listOf, textOf } from '@cms/plugin-sdk/ui';
import './styles.css';

const labelsOf = (data: ItemData) => listOf<string>(data.labels).join(', ');

/** O próprio cardápio, na ordem em que o cliente lê. */
function Menu({ items, onOpen }: ItemsProps) {
  const dishes = [...items].sort(
    (left, right) => numberOf(left.position) - numberOf(right.position),
  );
  return (
    <div className="menu-card">
      {groupBy(dishes, (dish) => textOf(dish.section) || 'Sem seção').map(
        ([section, entries]) => (
          <section key={section}>
            <h2>{section}</h2>
            <ul className="plug-list">
              {entries.map((dish) => (
                <li
                  key={dish.id}
                  className="plug-hit"
                  data-missing={dish.isAvailable === false || undefined}
                >
                  <div className="menu-line">
                    <OpenItem item={dish} onOpen={onOpen} />
                    <i aria-hidden />
                    <b className="plug-num">{reais(dish.price)}</b>
                  </div>
                  <p className="plug-muted">{textOf(dish.summary)}</p>
                  <p className="menu-notes">
                    <State item={dish} />
                    {dish.isAvailable === false && <strong>Em falta hoje</strong>}
                    <span className="plug-small">{labelsOf(dish)}</span>
                  </p>
                </li>
              ))}
            </ul>
          </section>
        ),
      )}
    </div>
  );
}

const Preview = ({ data }: { data: ItemData }) => (
  <div className="menu-card menu-single">
    <h2>{textOf(data.section) || 'Seção'}</h2>
    {!!data.imageUrl && (
      <div className="menu-photo">
        <Photo src={data.imageUrl} />
      </div>
    )}
    <div className="menu-line">
      <span className="plug-name">{textOf(data.title) || 'Nome do prato'}</span>
      <i aria-hidden />
      <b className="plug-num">{reais(data.price)}</b>
    </div>
    <p className="plug-muted">{textOf(data.summary) || 'Ingredientes'}</p>
    <p className="plug-small">{labelsOf(data)}</p>
  </div>
);

export default defineAdmin({
  collections: {
    'menu-dishes': {
      addLabel: 'Pôr no cardápio',
      emptyMessage: 'O cardápio está em branco. Comece pelo prato que mais sai.',
      searchLabel: 'Buscar prato',
      List: Menu,
      Preview,
      layout: 'split',
      sections: [
        { title: 'Prato', fields: ['title', 'section', 'summary', 'price'] },
        { title: 'Hoje', fields: ['isAvailable', 'position'] },
        { title: 'Selos e foto', fields: ['labels', 'imageUrl'] },
      ],
      suggestions: {
        section: ['Entradas', 'Pratos', 'Sobremesas', 'Bebidas'],
        labels: ['Vegano', 'Vegetariano', 'Sem glúten', 'Sem lactose', 'Picante'],
      },
    },
  },
});
