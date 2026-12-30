import { defineBlock, type BlockRenderProps } from '@cms/plugin-sdk';
import { dateOf, money, Prose, safeHref, textOf, type Item } from '@cms/plugin-sdk/ui';

interface Props {
  ticketLabel?: string;
}

const stamp = (iso: unknown) =>
  new Date(textOf(iso)).toISOString().replace(/[-:]|\.\d{3}/g, '');
const placeOf = (event: Item) =>
  [event.place, event.city].map(textOf).filter(Boolean).join(', ');
const calendarLink = (event: Item) =>
  `https://calendar.google.com/calendar/render?${new URLSearchParams({
    action: 'TEMPLATE',
    text: textOf(event.title),
    dates: `${stamp(event.startsAt)}/${stamp(event.endsAt)}`,
    location: placeOf(event),
    details: textOf(event.summary),
  })}`;

function EventDetail({
  props,
  data: event,
  ctx: context,
}: BlockRenderProps<Props, Item>) {
  if (!event) return null;
  const part = (value: unknown, options: Intl.DateTimeFormatOptions) =>
    dateOf(value, context.locale, options);
  const clock = { hour: '2-digit', minute: '2-digit' } as const;
  const long = { weekday: 'long', day: 'numeric', month: 'long' } as const;
  const isOver = Date.parse(textOf(event.endsAt)) < Date.now();
  const lastDay = part(event.endsAt, long);
  const isOneDay = lastDay === part(event.startsAt, long);
  const ticket = safeHref(event.ticketUrl);
  return (
    <article className="event-page">
      <header>
        <time dateTime={textOf(event.startsAt)}>
          <b>{part(event.startsAt, { day: '2-digit' })}</b>
          <span>{part(event.startsAt, { month: 'long', year: 'numeric' })}</span>
        </time>
        <div>
          <h1>{textOf(event.title)}</h1>
          {textOf(event.summary) && <p>{textOf(event.summary)}</p>}
        </div>
      </header>
      <div className="event-body">
        <div>
          {safeHref(event.imageUrl) && <img src={safeHref(event.imageUrl)} alt="" />}
          <Prose text={event.content} />
        </div>
        <aside className="event-stub">
          <p>
            <strong>{part(event.startsAt, long)}</strong>
            {part(event.startsAt, clock)} às {part(event.endsAt, clock)}
            {!isOneDay && ` de ${lastDay}`}
          </p>
          {placeOf(event) && (
            <p>
              <strong>{textOf(event.place) || textOf(event.city)}</strong>
              {event.place ? textOf(event.city) : ''}
            </p>
          )}
          <p className="event-value">
            {event.price ? money(event.price, context.locale) : 'Gratuito'}
          </p>
          {isOver ? (
            <p>Este evento já terminou.</p>
          ) : (
            <>
              {ticket && (
                <a className="cms-button" href={ticket}>
                  {props.ticketLabel || 'Garantir ingresso'}
                </a>
              )}
              <a href={calendarLink(event)} target="_blank" rel="noreferrer">
                Salvar no Google Agenda
              </a>
            </>
          )}
        </aside>
      </div>
    </article>
  );
}

export default defineBlock<Props, Item>({
  rendererKey: 'cms.events/event-detail',
  component: EventDetail,
});
