import { defineBlock, type BlockRenderProps } from '@cms/plugin-sdk';
import {
  dateOf,
  FilterLinks,
  Filters,
  hrefOf,
  optionsOf,
  safeHref,
  textOf,
  type Item,
  type ListData,
} from '@cms/plugin-sdk/ui';

interface Props {
  heading?: string;
  columns?: number;
  showFilters?: boolean;
}
const SECTIONS = [
  'Geral',
  'Política',
  'Economia',
  'Esportes',
  'Cultura',
  'Tecnologia',
  'Saúde',
];
const kickerOf = (item: Item) => textOf(item.kicker) || textOf(item.section);

const SIDE = 3;

/** Capa de jornal: manchete, chamadas ao lado e o resto em colunas com fio. */
function NewsFront({ props, data, ctx: context }: BlockRenderProps<Props, ListData>) {
  const items = data?.items ?? [];
  const headline = items.find((item) => item.isHeadline === true) ?? items[0];
  const others = items.filter((item) => item !== headline);
  const story = (item: Item, hasPhoto: boolean) => (
    <article key={item.id} className="news-story">
      {hasPhoto && safeHref(item.imageUrl) && (
        <img src={safeHref(item.imageUrl)} alt="" loading="lazy" />
      )}
      <p className="news-hat">{kickerOf(item)}</p>
      <h3>
        <a href={hrefOf(data, item)}>{textOf(item.title)}</a>
      </h3>
      <time dateTime={textOf(item.publishedAt)}>
        {dateOf(item.publishedAt, context.locale, {
          dateStyle: 'short',
          timeStyle: 'short',
        })}
      </time>
    </article>
  );
  return (
    <div className="news-front">
      {props.showFilters !== false && (
        <div className="news-bar">
          <FilterLinks
            name="editoria"
            label="Editorias"
            all="Capa"
            options={optionsOf(SECTIONS)}
            className="news-sections"
          />
          <Filters
            fields={[{ name: 'q', label: 'Buscar notícia', type: 'search' }]}
            buttonLabel="Buscar"
          />
        </div>
      )}
      {!headline && <p className="cms-kit-muted">Nenhuma notícia por aqui.</p>}
      {headline && (
        <div className="news-top">
          <article className="news-headline">
            <p className="news-hat">{kickerOf(headline)}</p>
            <h2>
              <a href={hrefOf(data, headline)}>{textOf(headline.title)}</a>
            </h2>
            {textOf(headline.summary) && <p>{textOf(headline.summary)}</p>}
            {safeHref(headline.imageUrl) && (
              <img src={safeHref(headline.imageUrl)} alt="" />
            )}
          </article>
          {others.length > 0 && (
            <div className="news-side">
              {others.slice(0, SIDE).map((item) => story(item, false))}
            </div>
          )}
        </div>
      )}
      {others.length > SIDE && (
        <section className="news-more">
          {props.heading && <h2>{props.heading}</h2>}
          <div style={{ ['--cols' as string]: String(Number(props.columns) || 3) }}>
            {others.slice(SIDE).map((item) => story(item, true))}
          </div>
        </section>
      )}
    </div>
  );
}

export default defineBlock<Props, ListData>({
  rendererKey: 'cms.news/news-front',
  component: NewsFront,
});
