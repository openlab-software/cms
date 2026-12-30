import { defineBlock, type BlockRenderProps } from '@cms/plugin-sdk';
import { hrefOf, textOf, type ListData } from '@cms/plugin-sdk/ui';

interface Props {
  label?: string;
}

function NewsTicker({ props, data, ctx: context }: BlockRenderProps<Props, ListData>) {
  const items = data?.items ?? [];
  if (items.length === 0 && context.mode !== 'canvas') return null;
  return (
    <aside className="news-ticker" aria-label={props.label || 'Urgente'}>
      <strong>{props.label || 'Urgente'}</strong>
      {items.length === 0 && (
        <span>As notícias marcadas como urgentes aparecem aqui.</span>
      )}
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <a href={hrefOf(data, item)}>{textOf(item.title)}</a>
          </li>
        ))}
      </ul>
    </aside>
  );
}

export default defineBlock<Props, ListData>({
  rendererKey: 'cms.news/news-ticker',
  component: NewsTicker,
});
