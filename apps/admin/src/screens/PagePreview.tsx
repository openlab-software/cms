import { DEFAULT_THEME } from '@cms/layout-engine';
import { useQuery } from '@tanstack/react-query';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { StaticCanvas } from '@/editor/Canvas';
import { FRAME_WIDTH } from '@/editor/store';
import {
  api,
  type BlockNode,
  type BlockType,
  type Fragment,
  type Page,
  type Version,
} from '@/lib/api';
import { fragmentInSlot, useFragments } from '@/lib/content';
import { useActiveTheme } from '@/lib/themes';
import * as css from './pages.css';

const WIDTH = FRAME_WIDTH.lg;
const NO_BLOCKS: BlockNode[] = [];

/** A versão mais nova da página: a mesma que o editor abre. */
const latestOf = (page: Page) => page.draftVersion ?? page.publishedVersion;

/** Prévia da página. Só busca o conteúdo quando chega perto da área visível. */
export function PagePreview({ page }: { page: Page }) {
  const box = useRef<HTMLDivElement>(null);
  const [isNear, setIsNear] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        setIsNear(true);
        observer.disconnect();
      },
      { rootMargin: '300px' },
    );
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);
  const latest = latestOf(page);
  const version = useQuery({
    // rowVersion muda a cada salvamento: a prévia só é buscada de novo se a página mudou
    queryKey: ['page-preview', latest?.id, latest?.rowVersion],
    enabled: isNear && !!latest,
    staleTime: Infinity,
    queryFn: () => api<Version>(`/versions/page/${latest!.id}`),
  });
  return (
    <div ref={box} className={css.preview} aria-hidden>
      {version.data ? (
        <SitePreview
          path={page.routes[0]?.fullPath ?? '/'}
          tree={version.data.document.tree}
          locale={page.routes[0]?.locale}
        />
      ) : version.error || !latest ? (
        <PreviewNote>Prévia indisponível</PreviewNote>
      ) : (
        <div className={css.skeleton} />
      )}
    </div>
  );
}

const PreviewNote = ({ children }: { children: ReactNode }) => (
  <div className={css.previewNote}>{children}</div>
);

/**
 * O conteúdo dentro do cabeçalho e do rodapé que o site usa nesse endereço, com o tema em
 * uso, reduzido à largura de quem o contém.
 */
export function SitePreview({
  path,
  tree,
  locale = 'pt-BR',
}: {
  path: string;
  tree: BlockNode[];
  locale?: string;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0, page: 0 });
  useEffect(() => {
    const measure = () =>
      setSize({
        width: frame.current?.clientWidth ?? 0,
        height: frame.current?.clientHeight ?? 0,
        page: page.current?.offsetHeight ?? 0,
      });
    const observer = new ResizeObserver(measure);
    observer.observe(frame.current!);
    observer.observe(page.current!);
    return () => observer.disconnect();
  }, []);

  const types = useQuery({
    queryKey: ['block-types'],
    queryFn: () => api<BlockType[]>('/block-types'),
  });
  const typeMap = useMemo(
    () => new Map((types.data ?? []).map((blockType) => [blockType.code, blockType])),
    [types.data],
  );
  const theme = useActiveTheme();
  const fragments = useFragments();
  const items = fragments.data?.items ?? [];
  const header = useFragmentTree(fragmentInSlot(items, 'header', path));
  const footer = useFragmentTree(fragmentInSlot(items, 'footer', path));
  const regions = useMemo(
    () => ({ header: header.tree, main: tree, footer: footer.tree }),
    [header.tree, tree, footer.tree],
  );
  const isLoading =
    types.isLoading ||
    theme.isLoading ||
    fragments.isLoading ||
    header.isLoading ||
    footer.isLoading;

  const scale = size.width / WIDTH;
  // quanto falta mostrar: a prévia desliza isso quando se aponta para o cartão
  const hidden = Math.max(0, size.page * scale - size.height);
  return (
    <div ref={frame} className={css.previewWindow}>
      <div
        className={css.previewPan}
        style={
          {
            '--hidden': `${-hidden}px`,
            '--pan': `${Math.min(6000, 600 + hidden * 6)}ms`,
          } as CSSProperties
        }
      >
        <div
          ref={page}
          className={css.previewPage}
          style={{ width: WIDTH, transform: `scale(${scale})` }}
        >
          {!isLoading && size.width > 0 && (
            <StaticCanvas
              regions={regions}
              types={typeMap}
              locale={locale}
              tokens={theme.data?.attributes.publishedTokens ?? DEFAULT_THEME}
              minHeight={size.height / scale}
            />
          )}
        </div>
      </div>
      {isLoading ? (
        <div className={css.skeleton} />
      ) : (
        tree.length === 0 && <span className={css.emptyMark}>Página vazia</span>
      )}
    </div>
  );
}

function useFragmentTree(fragment?: Fragment | null) {
  const id = fragment?.publishedVersion?.id;
  const version = useQuery({
    queryKey: ['version', 'fragment', id],
    enabled: !!id,
    queryFn: () => api<Version>(`/versions/fragment/${id}`),
  });
  return {
    tree: version.data?.document.tree ?? NO_BLOCKS,
    isLoading: version.isLoading,
  };
}
