import {
  defineAdmin,
  groupBy,
  numberOf,
  OpenItem,
  reais,
  State,
  type ItemData,
  type ItemsProps,
  type RowsProps,
} from '@cms/plugin-sdk/admin';
import { textOf } from '@cms/plugin-sdk/ui';
import './styles.css';

const lengthOf = (value: unknown) => {
  const minutes = numberOf(value);
  const [hours, rest] = [Math.floor(minutes / 60), minutes % 60];
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
};
/** Altura proporcional à duração: 1 hora ocupa o dobro de meia hora. */
const tall = (value: unknown) => ({
  ['--tall' as string]: `${Math.min(300, Math.max(72, numberOf(value) * 1.6))}px`,
});

/** Uma coluna por agenda; cada serviço ocupa o espaço do tempo que gasta. */
const Agendas = ({ items, onOpen }: ItemsProps) => (
  <div className="booking-agendas">
    {groupBy(items, (item) => textOf(item.professional) || 'Agenda do local').map(
      ([professional, services]) => (
        <section key={professional}>
          <h2>{professional}</h2>
          {services.map((service) => (
            <article
              key={service.id}
              className="booking-slot plug-hit"
              style={tall(service.minutes)}
            >
              <b className="plug-num">{lengthOf(service.minutes)}</b>
              <OpenItem item={service} onOpen={onOpen} />
              <span>{service.price ? reais(service.price) : 'Preço a combinar'}</span>
              <State item={service} />
            </article>
          ))}
        </section>
      ),
    )}
  </div>
);

const WORKDAY = 8 * 60;
const Preview = ({ data }: { data: ItemData }) => {
  const minutes = numberOf(data.minutes);
  return (
    <div className="booking-day">
      <div className="booking-slot" style={tall(minutes || 30)}>
        <b>{minutes ? lengthOf(minutes) : 'Duração'}</b>
        <span className="plug-name">{textOf(data.title) || 'Nome do serviço'}</span>
        <span>{textOf(data.professional) || 'Agenda do local'}</span>
      </div>
      {minutes > 0 && (
        <p>Cabem até {Math.floor(WORKDAY / minutes)} num dia de 8 horas seguidas.</p>
      )}
    </div>
  );
};

const Bookings = ({ rows, actions }: RowsProps) => (
  <div className="booking-diary">
    {groupBy(rows, (row) => textOf(row.Dia)).map(([day, bookings]) => (
      <section key={day}>
        <h2 className="plug-num">{day}</h2>
        <ol className="plug-list">
          {bookings.map((booking) => (
            <li key={textOf(booking.id)}>
              <b className="plug-num">{textOf(booking.Horário)}</b>
              <span>
                <strong>{textOf(booking.Serviço)}</strong>
                <span className="plug-muted">{textOf(booking.Profissional)}</span>
              </span>
              <span>{textOf(booking.Cliente)}</span>
              {actions(booking)}
            </li>
          ))}
        </ol>
      </section>
    ))}
  </div>
);

export default defineAdmin({
  collections: {
    'booking-services': {
      addLabel: 'Novo serviço',
      emptyMessage: 'Nenhum serviço na agenda. Diga o que você faz e quanto demora.',
      searchLabel: 'Buscar serviço',
      List: Agendas,
      Preview,
      layout: 'split',
      sections: [
        { title: 'Serviço', fields: ['title', 'summary', 'price'] },
        { title: 'Tempo e agenda', fields: ['minutes', 'professional'] },
      ],
      suggestions: { minutes: [15, 30, 45, 60, 90, 120] },
    },
  },
  views: { 'list-bookings': Bookings },
});
