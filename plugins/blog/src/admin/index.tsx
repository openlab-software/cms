import {
  defineAdmin,
  isLive,
  OpenItem,
  Photo,
  plural,
  type AdminItem,
  type ItemData,
  type ItemsProps,
} from '@cms/plugin-sdk/admin';
import { dateOf, textOf } from '@cms/plugin-sdk/ui';
import './styles.css';

const wordsOf = (data: ItemData) =>
  textOf(data.content).split(/\s+/).filter(Boolean).length;
const minutesOf = (data: ItemData) => Math.max(1, Math.round(wordsOf(data) / 200));

/** Mesa de quem escreve: de um lado o que falta terminar, do outro o que já saiu. */
function Posts({ items, onOpen }: ItemsProps) {
  const lane = (title: string, posts: AdminItem[], nothing: string) => (
    <section className="blog-lane">
      <h2>{title}</h2>
      {posts.length === 0 && <p className="plug-muted">{nothing}</p>}
      {posts.map((post) => (
        <article key={post.id} className="blog-sheet plug-hit">
          <h3>
            <OpenItem item={post} onOpen={onOpen} />
          </h3>
          <p className="blog-excerpt">
            {textOf(post.summary) || textOf(post.content) || 'Ainda sem texto.'}
          </p>
          <p className="plug-muted plug-small">
            {[
              post.isFeatured === true && 'Em destaque',
              textOf(post.category),
              textOf(post.author),
              isLive(post)
                ? dateOf(post.publishedAt)
                : plural(wordsOf(post), 'palavra', 'palavras'),
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </article>
      ))}
    </section>
  );
  return (
    <div className="blog-desk">
      {lane(
        'Escrevendo',
        items.filter((item) => !isLive(item)),
        'Nenhum rascunho parado.',
      )}
      {lane('No ar', items.filter(isLive), 'Nada publicado ainda.')}
    </div>
  );
}

function Preview({ data }: { data: ItemData }) {
  return (
    <div className="blog-preview">
      <div className="blog-cover">
        <Photo src={data.imageUrl} missing="Sem capa" />
      </div>
      <strong>{textOf(data.title) || 'Título do post'}</strong>
      <p>{textOf(data.summary) || 'O resumo aparece aqui e nos buscadores.'}</p>
      <p className="plug-muted plug-small">
        {plural(wordsOf(data), 'palavra', 'palavras')}, {minutesOf(data)} min de leitura
      </p>
    </div>
  );
}

export default defineAdmin({
  collections: {
    posts: {
      addLabel: 'Escrever post',
      emptyMessage: 'O blog ainda não tem posts. O primeiro pode ser curto.',
      searchLabel: 'Buscar nos posts',
      List: Posts,
      Preview,
      layout: 'desk',
      sections: [
        { title: 'Texto', fields: ['title', 'summary', 'content'] },
        {
          title: 'Apresentação',
          isAside: true,
          fields: ['imageUrl', 'category', 'author', 'isFeatured'],
        },
      ],
    },
  },
});
