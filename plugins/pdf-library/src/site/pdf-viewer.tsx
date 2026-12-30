import { defineBlock, type BlockRenderProps } from '@cms/plugin-sdk';
import { safeHref } from '@cms/plugin-sdk/ui';

interface Props {
  title?: string;
  fileUrl?: string;
  height?: 'MD' | 'LG';
}

function PdfViewer({ props, ctx: context }: BlockRenderProps<Props>) {
  const href = safeHref(props.fileUrl);
  const title = props.title || 'Documento';
  if (!href)
    return context.mode === 'canvas' ? (
      <p className="cms-kit-muted">Escolha o PDF que vai aparecer aqui.</p>
    ) : null;
  return (
    <section className="cms-kit">
      <iframe
        className="pdf-frame"
        data-height={props.height ?? 'MD'}
        src={href}
        title={title}
        loading="lazy"
      />
      {/* boa parte dos celulares não mostra PDF dentro da página */}
      <p>
        <a href={href} target="_blank" rel="noreferrer">
          Abrir “{title}” em outra aba
        </a>
      </p>
    </section>
  );
}

export default defineBlock<Props>({
  rendererKey: 'cms.pdf-library/pdf-viewer',
  component: PdfViewer,
});
