import { defineBlock, type BlockRenderProps } from '@cms/plugin-sdk';
import {
  FilterLinks,
  Filters,
  optionsOf,
  safeHref,
  textOf,
  valuesOf,
  type ListData,
} from '@cms/plugin-sdk/ui';

interface Props {
  heading?: string;
  showFilters?: boolean;
}

/** Estante: cada documento é uma folha com o título na capa. */
function PdfList({ props, data }: BlockRenderProps<Props, ListData>) {
  const documents = data?.items ?? [];
  return (
    <section className="pdf-shelf">
      {props.heading && <h2>{props.heading}</h2>}
      {props.showFilters !== false && (
        <div className="pdf-tools">
          <Filters
            fields={[{ name: 'q', label: 'Procurar documento', type: 'search' }]}
            buttonLabel="Procurar"
          />
          <FilterLinks
            name="categoria"
            label="Categorias"
            all="Todos"
            options={optionsOf(valuesOf(documents, 'category'))}
            className="pdf-drawers"
          />
        </div>
      )}
      {documents.length === 0 && (
        <p className="cms-kit-muted">Nenhum documento por aqui.</p>
      )}
      <ul>
        {documents.map((document) => (
          <li key={document.id}>
            <a href={safeHref(document.fileUrl)} target="_blank" rel="noreferrer">
              <span className="pdf-cover">
                <span>{textOf(document.year)}</span>
                <strong>{textOf(document.title)}</strong>
                <span>{textOf(document.category)}</span>
              </span>
              <span className="pdf-open">Abrir PDF</span>
            </a>
            {textOf(document.summary) && <p>{textOf(document.summary)}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default defineBlock<Props, ListData>({
  rendererKey: 'cms.pdf-library/pdf-list',
  component: PdfList,
});
