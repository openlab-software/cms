import { useEffect, useState } from 'react';
import { defineBlock, type BlockRenderProps } from '@cms/plugin-sdk';

interface Props {
  heading?: string;
  includesSubtitles?: boolean;
  minimum?: number;
}
interface Entry {
  id: string;
  text: string;
  isSubtitle: boolean;
}
const SAMPLE: Entry[] = [
  { id: '', text: 'Primeiro título da página', isSubtitle: false },
  { id: '', text: 'Um subtítulo', isSubtitle: true },
  { id: '', text: 'Segundo título da página', isSubtitle: false },
];

const slugOf = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'secao';

/** Títulos do conteúdo, com um id em cada um para o link chegar até ele. */
function readHeadings(selector: string): Entry[] {
  const main = document.querySelector('main') ?? document.body;
  return [...main.querySelectorAll<HTMLElement>(selector)]
    .filter((heading) => heading.textContent?.trim())
    .map((heading) => {
      const text = heading.textContent!.trim();
      if (!heading.id) {
        const base = slugOf(text);
        let id = base;
        for (let number = 2; document.getElementById(id); number++)
          id = `${base}-${number}`;
        heading.id = id;
      }
      return { id: heading.id, text, isSubtitle: heading.tagName === 'H3' };
    });
}

function TableOfContents({ props, ctx: context }: BlockRenderProps<Props>) {
  const isCanvas = context.mode === 'canvas';
  const [entries, setEntries] = useState<Entry[]>(isCanvas ? SAMPLE : []);
  const selector = props.includesSubtitles === false ? 'h2' : 'h2, h3';
  useEffect(() => {
    if (!isCanvas) setEntries(readHeadings(selector));
  }, [isCanvas, selector]);
  const [current, setCurrent] = useState('');
  useEffect(() => {
    if (isCanvas || entries.length === 0) return;
    // o título que passou por último pelo alto da tela é o trecho em leitura
    const follow = () => {
      const passed = entries.filter(({ id }) => {
        const heading = document.getElementById(id);
        return !!heading && heading.getBoundingClientRect().top < 140;
      });
      setCurrent(passed.at(-1)?.id ?? '');
    };
    follow();
    window.addEventListener('scroll', follow, { passive: true });
    return () => window.removeEventListener('scroll', follow);
  }, [entries, isCanvas]);
  if (entries.length < (props.minimum ?? 2)) return null;
  const heading = props.heading || 'Nesta página';
  return (
    <nav className="toc" aria-label={heading}>
      <strong>{heading}</strong>
      <ol>
        {entries.map((entry, index) => (
          <li key={index} data-subtitle={entry.isSubtitle || undefined}>
            <a
              href={isCanvas ? undefined : `#${entry.id}`}
              aria-current={entry.id && entry.id === current ? 'true' : undefined}
            >
              {entry.text}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

export default defineBlock<Props>({
  rendererKey: 'cms.table-of-contents/table-of-contents',
  component: TableOfContents,
});
