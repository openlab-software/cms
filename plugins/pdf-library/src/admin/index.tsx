import {
  defineAdmin,
  groupBy,
  OpenItem,
  plural,
  State,
  type ItemData,
  type ItemsProps,
} from '@cms/plugin-sdk/admin';
import { safeHref, textOf } from '@cms/plugin-sdk/ui';
import './styles.css';

/** Arquivo de pastas: uma por categoria, com os documentos em pé pelo ano. */
const Cabinet = ({ items, onOpen }: ItemsProps) => (
  <div className="pdf-cabinet">
    {groupBy(items, (item) => textOf(item.category) || 'Sem categoria').map(
      ([category, documents]) => (
        <section key={category}>
          <h2>
            {category}
            <small>{plural(documents.length, 'documento', 'documentos')}</small>
          </h2>
          <ul className="plug-list">
            {documents.map((document) => (
              <li key={document.id} className="plug-hit">
                <span className="pdf-year plug-num">
                  {textOf(document.year) || 's/d'}
                </span>
                <OpenItem item={document} onOpen={onOpen} />
                <State item={document} />
                {safeHref(document.fileUrl) && (
                  <a href={safeHref(document.fileUrl)} target="_blank" rel="noreferrer">
                    Abrir PDF
                  </a>
                )}
              </li>
            ))}
          </ul>
        </section>
      ),
    )}
  </div>
);

const Preview = ({ data }: { data: ItemData }) => (
  <div className="pdf-desk">
    <div className="pdf-sheet">
      <span className="plug-num">{textOf(data.year)}</span>
      <strong>{textOf(data.title) || 'Título do documento'}</strong>
      <span>{textOf(data.category)}</span>
    </div>
    {safeHref(data.fileUrl) ? (
      <a href={safeHref(data.fileUrl)} target="_blank" rel="noreferrer">
        Abrir o PDF para conferir
      </a>
    ) : (
      <p className="plug-muted">Ainda sem arquivo.</p>
    )}
  </div>
);

export default defineAdmin({
  collections: {
    documents: {
      addLabel: 'Arquivar documento',
      emptyMessage: 'O arquivo está vazio. Envie o PDF em Mídia e cadastre-o aqui.',
      searchLabel: 'Buscar documento',
      List: Cabinet,
      Preview,
      layout: 'split',
      sections: [
        { title: 'Arquivo', fields: ['fileUrl'] },
        { title: 'Etiqueta', fields: ['title', 'category', 'year', 'summary'] },
      ],
      suggestions: {
        category: ['Relatórios', 'Editais', 'Manuais', 'Atas'],
        year: [0, 1, 2].map((ago) => new Date().getFullYear() - ago),
      },
    },
  },
});
