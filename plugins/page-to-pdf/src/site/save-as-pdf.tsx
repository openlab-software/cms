import { useEffect, useState } from 'react';
import { defineBlock, type BlockRenderProps } from '@cms/plugin-sdk';

interface Props {
  label?: string;
  showsAddress?: boolean;
}

function SaveAsPdf({ props, ctx: context }: BlockRenderProps<Props>) {
  const [address, setAddress] = useState('');
  useEffect(() => setAddress(location.origin + location.pathname), []);
  return (
    <div className="save-as-pdf">
      <button
        type="button"
        className="cms-button"
        onClick={() => context.mode !== 'canvas' && window.print()}
      >
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path d="M6 2h8l5 5v7H6zM11 16h2v3h3l-4 4-4-4h3z" fill="currentColor" />
        </svg>
        {props.label || 'Salvar em PDF'}
      </button>
      {props.showsAddress !== false && <p className="save-as-pdf-address">{address}</p>}
    </div>
  );
}

export default defineBlock<Props>({
  rendererKey: 'cms.page-to-pdf/save-as-pdf',
  component: SaveAsPdf,
});
