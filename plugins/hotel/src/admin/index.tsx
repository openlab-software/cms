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
  type Row,
  type RowsProps,
} from '@cms/plugin-sdk/admin';
import { listOf, textOf } from '@cms/plugin-sdk/ui';
import './styles.css';

const MOST_KEYS = 24;
/** Um quadrado por quarto deste tipo, como o quadro de chaves da recepção. */
const Keys = ({ quantity }: { quantity: number }) => (
  <span
    className="hotel-keys"
    role="img"
    aria-label={plural(quantity, 'quarto', 'quartos')}
  >
    {Array.from({ length: Math.min(quantity, MOST_KEYS) }, (_key, index) => (
      <i key={index} />
    ))}
    {quantity > MOST_KEYS && <small>e mais {quantity - MOST_KEYS}</small>}
  </span>
);

const Rooms = ({ items, onOpen }: ItemsProps) => (
  <ul className="hotel-rooms plug-list">
    {items.map((room) => (
      <li key={room.id} className="plug-hit">
        <div className="hotel-photo">
          <Photo src={room.imageUrl} />
        </div>
        <div className="hotel-about">
          <h3>
            <OpenItem item={room} onOpen={onOpen} />
          </h3>
          <p className="plug-muted">
            {[
              `até ${plural(numberOf(room.guests), 'pessoa', 'pessoas')}`,
              ...listOf<string>(room.amenities),
            ].join(', ')}
          </p>
          <Keys quantity={numberOf(room.quantity)} />
        </div>
        <div className="hotel-rate">
          <b className="plug-num">{reais(room.price)}</b>
          <span className="plug-muted">por noite</span>
          <State item={room} />
        </div>
      </li>
    ))}
  </ul>
);

const Preview = ({ data }: { data: ItemData }) => (
  <div className="hotel-card">
    <div className="hotel-card-photo">
      <Photo src={data.imageUrl} missing="A foto principal abre a página do quarto" />
    </div>
    <div>
      <strong>{textOf(data.title) || 'Nome do quarto'}</strong>
      <p>{listOf<string>(data.amenities).join(', ') || 'Marque as comodidades abaixo'}</p>
      <p>
        {plural(numberOf(data.guests), 'pessoa', 'pessoas')},{' '}
        {plural(numberOf(data.quantity ?? 1), 'quarto deste tipo', 'quartos deste tipo')}
      </p>
      <b className="plug-num">{reais(data.price)} por noite</b>
    </div>
  </div>
);

const DAYS = 21;
const DAY = 86_400_000;
const timeOf = (day: unknown) => {
  const [date, month, year] = textOf(day).split('/').map(Number);
  return Date.UTC(year, month - 1, date);
};

/** Mapa de ocupação das próximas três semanas e, abaixo, os pedidos a confirmar. */
function Reservations({ rows, actions }: RowsProps) {
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const waiting = rows.filter((row) => row.Situação === 'A confirmar');
  const valid = rows.filter((row) => row.Situação !== 'Cancelada');
  const visible = valid.filter(
    (row) => timeOf(row.Saída) > today && timeOf(row.Entrada) < today + DAYS * DAY,
  );
  const column = (day: unknown) =>
    Math.min(DAYS, Math.max(0, Math.round((timeOf(day) - today) / DAY))) + 1;
  const stay = (row: Row) => `${textOf(row.Entrada)} a ${textOf(row.Saída)}`;
  return (
    <div className="hotel-desk">
      <section>
        <h2>Próximas três semanas</h2>
        <div className="hotel-map">
          <div className="hotel-days plug-num" aria-hidden>
            {Array.from({ length: DAYS }, (_day, index) => (
              <span key={index}>{new Date(today + index * DAY).getUTCDate()}</span>
            ))}
          </div>
          {visible.length === 0 && (
            <p className="plug-muted">Nenhuma estadia nesse período.</p>
          )}
          {visible.map((row) => (
            <div key={textOf(row.id)} className="hotel-days">
              <span
                className="hotel-stay"
                data-waiting={row.Situação === 'A confirmar' || undefined}
                title={`${textOf(row.Hóspede)}: ${stay(row)}`}
                style={{ gridColumn: `${column(row.Entrada)} / ${column(row.Saída)}` }}
              >
                {textOf(row.Quarto)}, {textOf(row.Hóspede).split(',')[0]}
              </span>
            </div>
          ))}
        </div>
      </section>
      <section>
        <h2>{waiting.length > 0 ? 'Pedidos e reservas' : 'Reservas'}</h2>
        <ul className="hotel-stays plug-list">
          {[...waiting, ...rows.filter((row) => !waiting.includes(row))].map((row) => (
            <li key={textOf(row.id)}>
              <span>
                <b>{textOf(row.Quarto)}</b>
                <span className="plug-muted">{textOf(row.Situação)}</span>
              </span>
              <span className="plug-num">
                {stay(row)}
                <span className="plug-muted">
                  {plural(numberOf(row.Pessoas), 'pessoa', 'pessoas')},{' '}
                  {textOf(row.Total)}
                </span>
              </span>
              <span>{textOf(row.Hóspede)}</span>
              {row.Situação === 'Cancelada'
                ? null
                : actions(
                    row,
                    row.Situação === 'A confirmar' ? undefined : ['cancel-reservation'],
                  )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export default defineAdmin({
  collections: {
    'hotel-rooms': {
      addLabel: 'Novo tipo de quarto',
      emptyMessage: 'Nenhum quarto cadastrado. Um cadastro vale para todos os iguais.',
      searchLabel: 'Buscar quarto',
      List: Rooms,
      Preview,
      layout: 'stage',
      sections: [
        { title: 'Quarto', fields: ['title', 'guests', 'quantity', 'price'] },
        { title: 'Comodidades', fields: ['amenities'] },
        { title: 'Fotos', fields: ['imageUrl', 'gallery'] },
        { title: 'Texto', fields: ['summary', 'content'] },
      ],
      suggestions: {
        amenities: [
          'Wi-Fi',
          'Café da manhã',
          'Ar-condicionado',
          'Vista para o mar',
          'Banheira',
          'Varanda',
          'Estacionamento',
          'Aceita pets',
        ],
      },
    },
  },
  views: { 'list-reservations': Reservations },
});
