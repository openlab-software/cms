import { Check, Info, Quote as QuoteMark, TriangleAlert } from 'lucide-react';
import {
  BlockHead,
  itemsOf,
  linesOf,
  Missing,
  Paragraphs,
  textOf,
  type BlockProps,
} from './shared';

export const Spacer = ({ props }: BlockProps) => (
  <div className="cms-spacer" data-size={textOf(props.size) || 'MD'} aria-hidden />
);

export const Divider = ({ props }: BlockProps) => (
  <hr className="cms-divider" data-look={textOf(props.look) || 'SOLID'} />
);

export function Quote({ props }: BlockProps) {
  return (
    <figure className="cms-quote">
      <QuoteMark size={28} aria-hidden />
      <blockquote>
        <Paragraphs text={props.text} />
      </blockquote>
      {textOf(props.author) && (
        <figcaption>
          <strong>{textOf(props.author)}</strong>
          {textOf(props.role) && <span>{textOf(props.role)}</span>}
        </figcaption>
      )}
    </figure>
  );
}

export function Faq({ props }: BlockProps) {
  return (
    <div className="cms-block">
      <BlockHead props={props} />
      <div className="cms-faq">
        {itemsOf(props.items).map((item, i) => (
          <details key={i} open={(i === 0 && props.openFirst === true) || undefined}>
            <summary>{textOf(item.question)}</summary>
            <div>
              <Paragraphs text={item.answer} />
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}

/** Uma linha por linha da tabela, com as células separadas por "|". */
export function DataTable({ props, ctx: context }: BlockProps) {
  const rows = linesOf(props.rows).map((line) =>
    line.split('|').map((cell) => cell.trim()),
  );
  if (rows.length === 0)
    return <Missing ctx={context}>Escreva as linhas da tabela em Propriedades</Missing>;
  const hasHeader = props.hasHeader !== false;
  const [header, ...body] = hasHeader ? rows : [[], ...rows];
  const width = Math.max(...rows.map((row) => row.length));
  const columns = Array.from({ length: width }, (_empty, i) => i);
  return (
    <div className="cms-table" role="region" aria-label="Tabela" tabIndex={0}>
      <table>
        {textOf(props.caption) && <caption>{textOf(props.caption)}</caption>}
        {hasHeader && (
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column} scope="col">
                  {header[column]}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {body.map((row, i) => (
            <tr key={i}>
              {columns.map((column) => (
                <td key={column}>{row[column]}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Checklist({ props }: BlockProps) {
  const marker = textOf(props.marker) || 'CHECK';
  const Tag = marker === 'NUMBER' ? 'ol' : 'ul';
  return (
    <div className="cms-block">
      <BlockHead props={props} />
      <Tag className="cms-checklist" data-marker={marker}>
        {linesOf(props.lines).map((line, i) => (
          <li key={i}>
            {marker === 'CHECK' && <Check size={20} aria-hidden />}
            <span>{line}</span>
          </li>
        ))}
      </Tag>
    </div>
  );
}

const CALLOUT_ICONS = { INFO: Info, WARNING: TriangleAlert, SUCCESS: Check };
export function Callout({ props }: BlockProps) {
  const tone = textOf(props.tone) as keyof typeof CALLOUT_ICONS;
  const Icon = CALLOUT_ICONS[tone] ?? Info;
  return (
    <aside className="cms-callout" data-tone={tone || 'INFO'}>
      <Icon size={22} aria-hidden />
      <div>
        {textOf(props.title) && <strong>{textOf(props.title)}</strong>}
        <Paragraphs text={props.text} />
      </div>
    </aside>
  );
}

export function Timeline({ props }: BlockProps) {
  return (
    <div className="cms-block">
      <BlockHead props={props} />
      <ol className="cms-timeline">
        {itemsOf(props.items).map((item, i) => (
          <li key={i}>
            {textOf(item.date) && <span className="cms-note">{textOf(item.date)}</span>}
            <h3>{textOf(item.title)}</h3>
            <Paragraphs text={item.text} />
          </li>
        ))}
      </ol>
    </div>
  );
}
