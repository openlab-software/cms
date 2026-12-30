import { defineBlock, type BlockRenderProps } from '@cms/plugin-sdk';
import {
  dateOf,
  FilterLinks,
  Filters,
  hrefOf,
  money,
  optionsOf,
  textOf,
  valuesOf,
  type Item,
  type ListData,
} from '@cms/plugin-sdk/ui';

interface Props {
  heading?: string;
  showFilters?: boolean;
}

/** Programação impressa: o mês à esquerda, um dia por linha, a data maior que tudo. */
function EventList({ props, data, ctx: context }: BlockRenderProps<Props, ListData>) {
  const events = data?.items ?? [];
  const part = (value: unknown, options: Intl.DateTimeFormatOptions) =>
    dateOf(value, context.locale, options);
  const months = new Map<string, Item[]>();
  for (const event of events) {
    const month = part(event.startsAt, { month: 'long', year: 'numeric' });
    months.set(month, [...(months.get(month) ?? []), event]);
  }
  return (
    <section className="event-guide">
      {props.heading && <h2>{props.heading}</h2>}
      {props.showFilters !== false && (
        <div className="event-tools">
          <FilterLinks
            name="cidade"
            label="Cidades"
            all="Todas as cidades"
            options={optionsOf(valuesOf(events, 'city'))}
            className="event-cities"
          />
          <Filters
            fields={[{ name: 'q', label: 'Buscar evento', type: 'search' }]}
            buttonLabel="Buscar"
          />
        </div>
      )}
      {events.length === 0 && (
        <p className="cms-kit-muted">Nenhum evento marcado por enquanto.</p>
      )}
      {[...months].map(([month, entries]) => (
        <section key={month} className="event-month">
          <h3>{month}</h3>
          <ol>
            {entries.map((event) => (
              <li key={event.id}>
                <time dateTime={textOf(event.startsAt)}>
                  <b>{part(event.startsAt, { day: '2-digit' })}</b>
                  <span>{part(event.startsAt, { weekday: 'short' })}</span>
                </time>
                <div>
                  <h4>
                    <a href={hrefOf(data, event)}>{textOf(event.title)}</a>
                  </h4>
                  <p>
                    {[event.place, event.city].map(textOf).filter(Boolean).join(', ')}
                  </p>
                </div>
                <p className="event-hour">
                  {part(event.startsAt, { hour: '2-digit', minute: '2-digit' })}
                </p>
                <p className="event-price">
                  {event.price ? money(event.price, context.locale) : 'Gratuito'}
                </p>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </section>
  );
}

export default defineBlock<Props, ListData>({
  rendererKey: 'cms.events/event-list',
  component: EventList,
});
