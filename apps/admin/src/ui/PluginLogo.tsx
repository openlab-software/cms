import type { CSSProperties } from 'react';
import type { Brand } from '@/lib/api';
import { logo } from '@/screens/plugins.css';

/** Plugin sem identidade no manifesto usa as cores do painel e a inicial do nome. */
const PLAIN = { color: '#0F6E56', ink: '#FFFFFF' };
export const brandStyle = (brand?: Brand) =>
  ({
    '--plug': brand?.color ?? PLAIN.color,
    '--plug-ink': brand?.ink ?? PLAIN.ink,
  }) as CSSProperties;

const initial = (name: string) =>
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><text x='32' y='50' ` +
  `font-family='monospace' font-size='52' text-anchor='middle' fill='${PLAIN.ink}'>` +
  `${name.replace(/[^\p{L}\p{N}]/gu, '').charAt(0)}</text></svg>`;

/** O SVG entra como imagem, nunca no HTML: script dentro dele não roda. */
export const PluginLogo = ({
  brand,
  name,
  size,
}: {
  brand?: Brand;
  name: string;
  size: number;
}) => (
  <img
    className={logo}
    src={`data:image/svg+xml,${encodeURIComponent(brand?.logo ?? initial(name))}`}
    width={size}
    height={size}
    alt=""
  />
);
