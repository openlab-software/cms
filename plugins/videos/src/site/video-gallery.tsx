import { defineBlock, type BlockRenderProps } from '@cms/plugin-sdk';
import {
  FilterLinks,
  Filters,
  hrefOf,
  optionsOf,
  safeHref,
  textOf,
  valuesOf,
  type Item,
  type ListData,
} from '@cms/plugin-sdk/ui';
import { minutesOf } from '#minutes';

interface Props {
  heading?: string;
  columns?: number;
  showFilters?: boolean;
}

/** Sala escura: um vídeo em cartaz e o acervo logo abaixo. */
function VideoGallery({ props, data, ctx: context }: BlockRenderProps<Props, ListData>) {
  const videos = data?.items ?? [];
  const screen = (video: Item) => (
    <span className="video-cover">
      {safeHref(video.imageUrl) && (
        <img src={safeHref(video.imageUrl)} alt="" loading="lazy" />
      )}
      <svg viewBox="0 0 24 24" width="48" height="48" aria-hidden="true">
        <path d="M8 5v14l11-7z" fill="currentColor" />
      </svg>
      {!!video.minutes && <span>{minutesOf(video.minutes, context.locale)}</span>}
    </span>
  );
  const [first, ...others] = videos;
  return (
    <section className="video-room">
      {props.heading && <h2>{props.heading}</h2>}
      {props.showFilters !== false && (
        <div className="video-tools">
          <FilterLinks
            name="categoria"
            label="Categorias"
            all="Todos"
            options={optionsOf(valuesOf(videos, 'category'))}
            className="video-shelves"
          />
          <Filters
            fields={[{ name: 'q', label: 'Buscar vídeo', type: 'search' }]}
            buttonLabel="Buscar"
          />
        </div>
      )}
      {!first && <p>Nenhum vídeo por aqui.</p>}
      {first && (
        <a className="video-first" href={hrefOf(data, first)}>
          {screen(first)}
          <span>
            <strong>{textOf(first.title)}</strong>
            {textOf(first.summary) && <span>{textOf(first.summary)}</span>}
          </span>
        </a>
      )}
      <ul style={{ ['--cols' as string]: String(Number(props.columns) || 3) }}>
        {others.map((video) => (
          <li key={video.id}>
            <a href={hrefOf(data, video)}>
              {screen(video)}
              <strong>{textOf(video.title)}</strong>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default defineBlock<Props, ListData>({
  rendererKey: 'cms.videos/video-gallery',
  component: VideoGallery,
});
