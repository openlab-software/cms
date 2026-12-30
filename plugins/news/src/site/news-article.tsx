import { defineBlock, type BlockRenderProps } from '@cms/plugin-sdk';
import { dateOf, Prose, safeHref, textOf, type Item } from '@cms/plugin-sdk/ui';

function NewsArticle({ data: item, ctx: context }: BlockRenderProps<unknown, Item>) {
  if (!item) return null;
  const published = dateOf(item.publishedAt, context.locale, {
    dateStyle: 'long',
    timeStyle: 'short',
  });
  return (
    <article className="news-article">
      <header>
        <p className="news-hat">{textOf(item.kicker) || textOf(item.section)}</p>
        <h1>{textOf(item.title)}</h1>
        {textOf(item.summary) && <p className="news-deck">{textOf(item.summary)}</p>}
        <p className="news-byline">
          {[textOf(item.author) && `Por ${textOf(item.author)}`, published]
            .filter(Boolean)
            .join(', ')}
        </p>
      </header>
      {safeHref(item.imageUrl) && (
        <figure className="news-photo">
          <img src={safeHref(item.imageUrl)} alt="" />
          {textOf(item.imageCredit) && (
            <figcaption className="cms-kit-muted">
              Foto: {textOf(item.imageCredit)}
            </figcaption>
          )}
        </figure>
      )}
      <Prose text={item.content} />
    </article>
  );
}

export default defineBlock<unknown, Item>({
  rendererKey: 'cms.news/news-article',
  component: NewsArticle,
});
