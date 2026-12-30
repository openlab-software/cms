import { useEffect, useState } from 'react';
import { defineBlock, type BlockRenderProps } from '@cms/plugin-sdk';
import {
  callPlugin,
  CONTACT_FIELDS,
  money,
  PluginForm,
  textOf,
  type Item,
  type ListData,
} from '@cms/plugin-sdk/ui';

interface Props {
  heading?: string;
  buttonLabel?: string;
}

const DAYS_AT_HAND = 10;

function BookingForm({ props, data, ctx: context }: BlockRenderProps<Props, ListData>) {
  const nameOfDay = (day: string, options: Intl.DateTimeFormatOptions) =>
    new Date(`${day}T12:00:00`).toLocaleDateString(context.locale, options);
  const services = data?.items ?? [];
  const isCanvas = context.mode === 'canvas';
  const [service, setService] = useState<Item | null>(null);
  const [date, setDate] = useState('');
  const [today, setToday] = useState('');
  const [times, setTimes] = useState<string[] | null>(null);
  const [time, setTime] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    const dayAfter = (count: number) => {
      const day = new Date();
      day.setDate(day.getDate() + count);
      return day.toLocaleDateString('sv-SE');
    };
    setToday(dayAfter(0));
    setDays(Array.from({ length: DAYS_AT_HAND }, (_day, index) => dayAfter(index)));
  }, []);
  const [days, setDays] = useState<string[]>([]);
  const serviceId = service?.id;
  useEffect(() => {
    setTimes(null);
    setTime('');
    setError('');
    if (!serviceId || !date || isCanvas) return;
    // a resposta de um dia que a pessoa já trocou é descartada
    let isCurrent = true;
    callPlugin<{ times: string[] }>('cms.booking', 'free-times', {
      service: serviceId,
      date,
    }).then(
      (output) => isCurrent && setTimes(output.times),
      (failure: Error) => isCurrent && setError(failure.message),
    );
    return () => {
      isCurrent = false;
    };
  }, [serviceId, date, isCanvas]);
  return (
    <section className="cms-kit booking">
      {props.heading && <h2>{props.heading}</h2>}
      {services.length === 0 && (
        <p className="cms-kit-muted">Nenhum serviço disponível por enquanto.</p>
      )}
      <ul className="booking-services">
        {services.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              aria-pressed={item.id === serviceId}
              onClick={() => setService(item)}
            >
              <strong>{textOf(item.title)}</strong>
              {textOf(item.summary) && <span>{textOf(item.summary)}</span>}
              <span>
                {[
                  `${textOf(item.minutes)} min`,
                  item.price ? money(item.price, context.locale) : '',
                  item.professional ? `com ${textOf(item.professional)}` : '',
                ]
                  .filter(Boolean)
                  .join(', ')}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {service && (
        <div className="booking-when">
          <div className="booking-days" role="group" aria-label="Dia">
            {days.map((day) => (
              <button
                key={day}
                type="button"
                aria-pressed={day === date}
                onClick={() => setDate(day)}
              >
                <span>{nameOfDay(day, { weekday: 'short' })}</span>
                <b>{nameOfDay(day, { day: '2-digit' })}</b>
                <span>{nameOfDay(day, { month: 'short' })}</span>
              </button>
            ))}
            <label>
              Outro dia
              <input
                type="date"
                min={today}
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </label>
          </div>
          {date && !times && !error && !isCanvas && (
            <p role="status">Procurando horários…</p>
          )}
          {times?.length === 0 && (
            <p role="status">Sem horário livre nesse dia. Escolha outro.</p>
          )}
          <div className="booking-times">
            {(times ?? []).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={option === time}
                onClick={() => setTime(option)}
              >
                {option}
              </button>
            ))}
          </div>
          {error && (
            <p role="alert" className="cms-kit-error">
              {error}
            </p>
          )}
          {time && (
            <PluginForm
              key={`${serviceId} ${date} ${time}`}
              pluginId="cms.booking"
              action="book"
              context={context}
              fields={CONTACT_FIELDS}
              toInput={(values) => ({ ...values, service: serviceId, date, time })}
              buttonLabel={props.buttonLabel || 'Agendar'}
            />
          )}
        </div>
      )}
    </section>
  );
}

export default defineBlock<Props, ListData>({
  rendererKey: 'cms.booking/booking-form',
  component: BookingForm,
});
