import { defineBlock, type BlockRenderProps } from '@cms/plugin-sdk';
import { dateOf, Prose, safeHref, textOf, type Item } from '@cms/plugin-sdk/ui';

interface Props {
  showAuthor?: boolean;
  showReadingTime?: boolean;
}

const WORDS_PER_MINUTE = 200;
const minutesOf = (text: string) =>
  Math.max(1, Math.round(text.split(/\s+/).length / WORDS_PER_MINUTE));

function BlogPost({ props, data: post, ctx: context }: BlockRenderProps<Props, Item>) {
  if (!post) return null;
  const about = [
    props.showAuthor !== false && textOf(post.author),
    dateOf(post.publishedAt, context.locale),
    props.showReadingTime !== false &&
      `${minutesOf(textOf(post.content))} min de leitura`,
    textOf(post.category),
  ].filter(Boolean) as string[];
  return (
    <article className="blog-post">
      <header>
        <h1>{textOf(post.title)}</h1>
        {textOf(post.summary) && <p>{textOf(post.summary)}</p>}
      </header>
      {safeHref(post.imageUrl) && <img src={safeHref(post.imageUrl)} alt="" />}
      <div className="blog-page">
        <aside>
          {about.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </aside>
        <Prose text={post.content} />
      </div>
    </article>
  );
}

export default defineBlock<Props, Item>({
  rendererKey: 'cms.blog/blog-post',
  component: BlogPost,
});
