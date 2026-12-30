import { useEffect, useState } from 'react';
import { defineBlock, type BlockRenderProps } from '@cms/plugin-sdk';

const NETWORKS = {
  whatsapp: {
    label: 'WhatsApp',
    link: (url: string, title: string) =>
      `https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}`,
  },
  facebook: {
    label: 'Facebook',
    link: (url: string) =>
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
  },
  linkedin: {
    label: 'LinkedIn',
    link: (url: string) =>
      `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
  },
  x: {
    label: 'X',
    link: (url: string, title: string) =>
      `https://x.com/intent/post?${new URLSearchParams({ url, text: title })}`,
  },
  email: {
    label: 'E-mail',
    link: (url: string, title: string) =>
      `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(url)}`,
  },
};
type Network = keyof typeof NETWORKS;
type Props = { heading?: string; copy?: boolean } & Partial<Record<Network, boolean>>;

function ShareButtons({ props, ctx: context }: BlockRenderProps<Props>) {
  const [page, setPage] = useState({ url: '', title: '' });
  const [copied, setCopied] = useState('');
  useEffect(() => {
    // sem os parâmetros: eles podem trazer o rastreio de quem compartilha
    setPage({ url: location.origin + location.pathname, title: document.title });
  }, []);
  const isCanvas = context.mode === 'canvas';
  const copy = () =>
    navigator.clipboard.writeText(page.url).then(
      () => setCopied('Link copiado'),
      () => setCopied('Não foi possível copiar; use a barra de endereço'),
    );
  const networks = (Object.keys(NETWORKS) as Network[]).filter(
    (network) => props[network] !== false,
  );
  return (
    <div className="share-strip">
      {props.heading && <strong>{props.heading}</strong>}
      <div>
        {networks.map((network) => (
          <a
            key={network}
            className="share-link"
            href={
              isCanvas || !page.url
                ? undefined
                : NETWORKS[network].link(page.url, page.title)
            }
            target={network === 'email' ? undefined : '_blank'}
            rel="noreferrer"
          >
            {NETWORKS[network].label}
          </a>
        ))}
        {props.copy !== false && (
          <button
            type="button"
            className="share-link"
            onClick={() => !isCanvas && void copy()}
          >
            Copiar link
          </button>
        )}
        <span role="status">{copied}</span>
      </div>
    </div>
  );
}

export default defineBlock<Props>({
  rendererKey: 'cms.share/share-buttons',
  component: ShareButtons,
});
