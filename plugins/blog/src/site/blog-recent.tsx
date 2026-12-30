import { defineBlock, type BlockRenderProps } from '@cms/plugin-sdk';
import { dateOf, hrefOf, safeHref, textOf, type ListData } from '@cms/plugin-sdk/ui';

interface Props {
  heading?: string;
  columns?: number;
}

function BlogRecent({ props, data, ctx: context }: BlockRenderProps<Props, ListData>) {
  // na página de um post, ele não aparece entre os recentes
  const posts = (data?.items ?? []).filter(
    ({ slug }) => slug !== context.routeParams?.slug,
  );
  if (posts.length === 0 && context.mode !== 'canvas') return null;
  return (
    <section className="blog-index">
      {props.heading && <h2>{props.heading}</h2>}
      {posts.length === 0 && (
        <p className="cms-kit-muted">Os posts mais novos aparecem aqui.</p>
      )}
      <ul
        className="blog-recent"
        style={{ ['--cols' as string]: String(Number(props.columns) || 3) }}
      >
        {posts.map((post) => (
          <li key={post.id}>
            {safeHref(post.imageUrl) && (
              <img src={safeHref(post.imageUrl)} alt="" loading="lazy" />
            )}
            <div>
              <h3>
                <a href={hrefOf(data, post)}>{textOf(post.title)}</a>
              </h3>
              <p className="blog-by">{dateOf(post.publishedAt, context.locale)}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default defineBlock<Props, ListData>({
  rendererKey: 'cms.blog/blog-recent',
  component: BlogRecent,
});
