import { useEffect, useState } from 'react';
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

interface Props {
  buttonLabel?: string;
}
interface Stay {
  checkIn: string;
  checkOut: string;
  message: string;
}
const dayOf = (date: Date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');

function RoomDetail({ props, data: room, ctx: context }: BlockRenderProps<Props, Item>) {
  const [today, setToday] = useState('');
  const [stay, setStay] = useState<Stay | null>(null);
  useEffect(() => setToday(dayOf(new Date())), []);
  if (!room) return null;
  const album = [
    { imageUrl: textOf(room.imageUrl), alt: textOf(room.title) },
    ...listOf<{ imageUrl?: string; alt?: string }>(room.gallery),
  ].filter(({ imageUrl }) => safeHref(imageUrl));
  return (
    <article className="hotel-room">
      <div className="hotel-album" data-photos={album.length}>
        {album.map((photo, index) => (
          <img
            key={index}
            src={safeHref(photo.imageUrl)}
            alt={photo.alt ?? ''}
            loading={index ? 'lazy' : undefined}
          />
        ))}
      </div>
      <div className="hotel-stay-page">
        <div>
          <h1>{textOf(room.title)}</h1>
          {textOf(room.summary) && <p>{textOf(room.summary)}</p>}
          <ul className="hotel-amenities">
            <li>Até {textOf(room.guests)} pessoas</li>
            {listOf<string>(room.amenities).map((amenity) => (
              <li key={amenity}>{amenity}</li>
            ))}
          </ul>
          <Prose text={room.content} />
        </div>
        <div className="cms-kit hotel-reserve">
          <h2>
            {money(room.price, context.locale)} <small>por noite</small>
          </h2>
          {stay ? (
            <>
              <p role="status">{stay.message}</p>
              <PluginForm
                pluginId="cms.hotel"
                action="reserve"
                context={context}
                fields={[
                  {
                    name: 'guests',
                    label: 'Pessoas',
                    type: 'number',
                    min: 1,
                    max: Number(room.guests),
                    isRequired: true,
                  },
                  ...CONTACT_FIELDS,
                ]}
                toInput={(values) => ({
                  ...values,
                  guests: Number(values.guests),
                  room: room.id,
                  checkIn: stay.checkIn,
                  checkOut: stay.checkOut,
                })}
                buttonLabel={props.buttonLabel || 'Pedir reserva'}
              />
              <div>
                <button
                  type="button"
                  className="cms-kit-choice"
                  onClick={() => setStay(null)}
                >
                  Trocar as datas
                </button>
              </div>
            </>
          ) : (
            <PluginForm
              pluginId="cms.hotel"
              action="availability"
              context={context}
              fields={[
                {
                  name: 'checkIn',
                  label: 'Entrada',
                  type: 'date',
                  min: today,
                  isRequired: true,
                },
                {
                  name: 'checkOut',
                  label: 'Saída',
                  type: 'date',
                  min: today,
                  isRequired: true,
                },
              ]}
              toInput={(values) => ({ ...values, room: room.id })}
              buttonLabel="Ver disponibilidade"
              onDone={(output: { message?: string }, { checkIn, checkOut }) =>
                setStay({ checkIn, checkOut, message: output.message ?? '' })
              }
            />
          )}
        </div>
      </div>
    </article>
  );
}

export default defineBlock<Props, Item>({
  rendererKey: 'cms.hotel/room-detail',
  component: RoomDetail,
});
