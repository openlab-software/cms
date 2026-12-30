import { defineBlock, type BlockRenderProps } from '@cms/plugin-sdk';
import {
  Filters,
  hrefOf,
  listOf,
  money,
  safeHref,
  textOf,
  type ListData,
} from '@cms/plugin-sdk/ui';

interface Props {
  heading?: string;
  showFilters?: boolean;
}

/** Tarifário: um quarto por faixa, foto larga e a diária na ponta. */
function RoomList({ props, data, ctx: context }: BlockRenderProps<Props, ListData>) {
  const rooms = data?.items ?? [];
  return (
    <section className="hotel-list">
      {props.heading && <h2>{props.heading}</h2>}
      {props.showFilters !== false && (
        <Filters
          fields={[
            {
              name: 'pessoas',
              label: 'Quantas pessoas vão dormir?',
              type: 'number',
              min: 1,
              max: 20,
            },
          ]}
          buttonLabel="Ver quartos"
        />
      )}
      {rooms.length === 0 && (
        <p className="cms-kit-muted">Nenhum quarto para essa quantidade de pessoas.</p>
      )}
      {rooms.map((room) => (
        <article key={room.id}>
          <div className="hotel-view">
            {safeHref(room.imageUrl) && (
              <img src={safeHref(room.imageUrl)} alt="" loading="lazy" />
            )}
          </div>
          <div className="hotel-text">
            <h3>
              <a href={hrefOf(data, room)}>{textOf(room.title)}</a>
            </h3>
            {textOf(room.summary) && <p>{textOf(room.summary)}</p>}
            <p className="hotel-includes">
              {[
                `Até ${textOf(room.guests)} ${room.guests === 1 ? 'pessoa' : 'pessoas'}`,
                ...listOf<string>(room.amenities),
              ].join(', ')}
            </p>
          </div>
          <p className="hotel-price">
            <strong>{money(room.price, context.locale)}</strong>
            por noite
            <span aria-hidden="true">Ver datas</span>
          </p>
        </article>
      ))}
    </section>
  );
}

export default defineBlock<Props, ListData>({
  rendererKey: 'cms.hotel/room-list',
  component: RoomList,
});
