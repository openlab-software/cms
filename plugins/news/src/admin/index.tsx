import {
  defineAdmin,
  groupBy,
  isLive,
  OpenItem,
  Photo,
  State,
  type AdminItem,
  type ItemData,
  type ItemsProps,
} from '@cms/plugin-sdk/admin';
import { dateOf, textOf } from '@cms/plugin-sdk/ui';
import './styles.css';

const kickerOf = (data: ItemData) => textOf(data.kicker) || textOf(data.section);
const timeOf = (item: AdminItem) =>
  dateOf(item.publishedAt, 'pt-BR', { dateStyle: 'short', timeStyle: 'short' });

/** Espelho da capa: a manchete, a faixa de urgentes e uma coluna por editoria. */
function FrontPage({ items, onOpen }: ItemsProps) {
  const live = items.filter(isLive);
  const headline = live.find((item) => item.isHeadline === true) ?? live[0];
  const urgent = live.filter((item) => item.isBreaking === true);
  const others = items.filter((item) => item !== headline);
  return (
    <div className="news-desk">
      {headline && (
        <article className="news-lead plug-hit">
          <div className="news-lead-photo">
            <Photo src={headline.imageUrl} missing="Manchete sem foto" />
          </div>
          <div>
            <p className="news-kicker">Manchete em {textOf(headline.section)}</p>
            <h2>
              <OpenItem item={headline} onOpen={onOpen} />
            </h2>
            <p>{textOf(headline.summary)}</p>
            <p className="plug-muted plug-small">{timeOf(headline)}</p>
          </div>
        </article>
      )}
      {urgent.length > 0 && (
        <div className="news-urgent">
          <strong>Na faixa de urgentes</strong>
          {urgent.map((item) => (
            <OpenItem key={item.id} item={item} onOpen={onOpen} />
          ))}
        </div>
      )}
      <div className="news-columns">
        {groupBy(others, (item) => textOf(item.section) || 'Geral').map(
          ([section, articles]) => (
            <section key={section}>
              <h2>{section}</h2>
              {articles.map((item) => (
                <article key={item.id} className="plug-hit">
                  <h3>
                    <OpenItem item={item} onOpen={onOpen} />
                  </h3>
                  <p className="news-meta">
                    <State item={item} />
                    <span className="plug-muted plug-small">{timeOf(item)}</span>
                  </p>
                </article>
              ))}
            </section>
          ),
        )}
      </div>
    </div>
  );
}

function Preview({ data }: { data: ItemData }) {
  return (
    <div className="news-clipping">
      <p className="news-kicker">{kickerOf(data) || 'Geral'}</p>
      <strong>{textOf(data.title) || 'O título da notícia'}</strong>
      <p>{textOf(data.summary) || 'A linha fina completa o título.'}</p>
      <div className="news-clipping-photo">
        <Photo src={data.imageUrl} />
      </div>
      <p className="plug-small plug-muted">
        {textOf(data.imageCredit) ? `Foto: ${textOf(data.imageCredit)}` : ''}
        {data.imageUrl && !data.imageCredit ? 'Falta o crédito da foto.' : ''}
      </p>
    </div>
  );
}

export default defineAdmin({
  collections: {
    news: {
      addLabel: 'Nova notícia',
      emptyMessage: 'A redação está vazia. A primeira notícia publicada vira a manchete.',
      searchLabel: 'Buscar notícia',
      List: FrontPage,
      Preview,
      layout: 'desk',
      sections: [
        { title: 'Chamada', fields: ['title', 'kicker', 'section', 'summary'] },
        { title: 'Reportagem', fields: ['content', 'author'] },
        {
          title: 'Lugar na capa',
          isAside: true,
          hint: 'Sem manchete marcada, a mais nova ocupa o lugar.',
          fields: ['isHeadline', 'isBreaking'],
        },
        { title: 'Foto', isAside: true, fields: ['imageUrl', 'imageCredit'] },
      ],
    },
  },
});
