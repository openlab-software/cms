import {
  defineAdmin,
  groupBy,
  OpenItem,
  reais,
  State,
  type AdminItem,
  type ItemData,
  type ItemsProps,
} from '@cms/plugin-sdk/admin';
import { dateOf, textOf } from '@cms/plugin-sdk/ui';
import './styles.css';

const part = (value: unknown, options: Intl.DateTimeFormatOptions) =>
  dateOf(value, 'pt-BR', options);
const hours = (data: ItemData) =>
  [data.startsAt, data.endsAt]
    .map((value) => part(value, { hour: '2-digit', minute: '2-digit' }))
    .filter(Boolean)
    .join(' às ');
const placeOf = (data: ItemData) =>
  [data.place, data.city].map(textOf).filter(Boolean).join(', ');
const priceOf = (data: ItemData) => (Number(data.price) ? reais(data.price) : 'Gratuito');

/** Agenda: os próximos por mês; o que já passou fica no fim, recolhido. */
function Agenda({ items, onOpen }: ItemsProps) {
  const sorted = [...items].sort((left, right) =>
    textOf(left.startsAt).localeCompare(textOf(right.startsAt)),
  );
  const isOver = (event: AdminItem) => Date.parse(textOf(event.endsAt)) < Date.now();
  const past = sorted.filter(isOver).reverse();
  const day = (event: AdminItem) => (
    <li key={event.id} className="plug-hit">
      <span className="events-day">
        <b>{part(event.startsAt, { day: '2-digit' })}</b>
        {part(event.startsAt, { weekday: 'short' })}
      </span>
      <span className="events-what">
        <OpenItem item={event} onOpen={onOpen} />
        <span className="plug-muted">{placeOf(event) || 'Local a definir'}</span>
      </span>
      <span className="plug-num">{hours(event)}</span>
      <span className="plug-num">{priceOf(event)}</span>
      <State item={event} />
    </li>
  );
  const month = (event: AdminItem) =>
    part(event.startsAt, { month: 'long', year: 'numeric' }) || 'Sem data';
  return (
    <div className="events-agenda">
      {groupBy(
        sorted.filter((event) => !isOver(event)),
        month,
      ).map(([name, events]) => (
        <section key={name}>
          <h2>{name}</h2>
          <ul className="plug-list">{events.map(day)}</ul>
        </section>
      ))}
      {past.length > 0 && (
        <details open={past.length === items.length}>
          <summary>Já aconteceram ({past.length})</summary>
          <ul className="plug-list">{past.map(day)}</ul>
        </details>
      )}
    </div>
  );
}

function Preview({ data }: { data: ItemData }) {
  const isBackwards =
    !!data.startsAt &&
    !!data.endsAt &&
    Date.parse(textOf(data.endsAt)) <= Date.parse(textOf(data.startsAt));
  const dayName = part(data.startsAt, { weekday: 'long' });
  const month = part(data.startsAt, { month: 'long' });
  return (
    <div className="events-poster">
      <b>{part(data.startsAt, { day: '2-digit' }) || '—'}</b>
      <span>{data.startsAt ? `${month}, ${dayName}` : 'Escolha a data'}</span>
      <strong>{textOf(data.title) || 'Nome do evento'}</strong>
      <span>{placeOf(data) || 'Local a definir'}</span>
      <span>{[hours(data), priceOf(data)].filter(Boolean).join(' · ')}</span>
      {isBackwards && <em role="status">O fim está antes do começo.</em>}
    </div>
  );
}

export default defineAdmin({
  collections: {
    events: {
      addLabel: 'Marcar evento',
      emptyMessage: 'A agenda está livre. Marque o primeiro evento.',
      searchLabel: 'Buscar na agenda',
      List: Agenda,
      Preview,
      layout: 'split',
      sections: [
        { title: 'Quando e onde', fields: ['startsAt', 'endsAt', 'place', 'city'] },
        { title: 'O evento', fields: ['title', 'summary', 'imageUrl', 'content'] },
        { title: 'Ingresso', fields: ['price', 'ticketUrl'] },
      ],
    },
  },
});
