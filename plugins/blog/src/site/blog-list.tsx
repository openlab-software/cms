import { defineBlock, type BlockRenderProps } from '@cms/plugin-sdk';
import {
  dateOf,
  FilterLinks,
  Filters,
  hrefOf,
  optionsOf,
  safeHref,
  textOf,
  valuesOf,
  type ListData,
} from '@cms/plugin-sdk/ui';

interface Props {
  heading?: string;
  columns?: number;
  showFilters?: boolean;
}

/** Índice de revista: um texto abre a página; os outros seguem em colunas de leitura. */
function BlogList({ props, data, ctx: context }: BlockRenderProps<Props, ListData>) {
  const items = data?.items ?? [];
  const lead = items.find((post) => post.isFeatured === true) ?? items[0];
  const others = items.filter((post) => post !== lead);
  return (
    <section className="blog-index">
      {props.heading && <h2>{props.heading}</h2>}
      {props.showFilters !== false && (
        <div className="blog-tools">
          <FilterLinks
            name="categoria"
            label="Categorias"
            all="Tudo"
            options={optionsOf(valuesOf(items, 'category'))}
            className="blog-topics"
          />
          <Filters
            fields={[{ name: 'q', label: 'Buscar no blog', type: 'search' }]}
            buttonLabel="Buscar"
          />
        </div>
      )}
      {!lead && <p className="cms-kit-muted">Nenhum post por aqui.</p>}
      {lead && (
        <article className="blog-lead" data-plain={!lead.imageUrl || undefined}>
          {safeHref(lead.imageUrl) && <img src={safeHref(lead.imageUrl)} alt="" />}
          <div>
            <h3>
              <a href={hrefOf(data, lead)}>{textOf(lead.title)}</a>
            </h3>
            {textOf(lead.summary) && <p>{textOf(lead.summary)}</p>}
            <p className="blog-by">
              {[
                textOf(lead.author),
                textOf(lead.category),
                dateOf(lead.publishedAt, context.locale),
              ]
                .filter(Boolean)
                .join(', ')}
            </p>
          </div>
        </article>
      )}
      <ul
        className="blog-others"
        style={{ ['--cols' as string]: String(Number(props.columns) || 3) }}
      >
        {others.map((post) => (
          <li key={post.id}>
            <h3>
              <a href={hrefOf(data, post)}>{textOf(post.title)}</a>
            </h3>
            {textOf(post.summary) && <p>{textOf(post.summary)}</p>}
            <p className="blog-by">
              {[textOf(post.category), dateOf(post.publishedAt, context.locale)]
                .filter(Boolean)
                .join(', ')}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default defineBlock<Props, ListData>({
  rendererKey: 'cms.blog/blog-list',
  component: BlogList,
});
