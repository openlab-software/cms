import { Copy } from 'lucide-react';
import { useState } from 'react';
import { can } from '@/lib/session';
import { useAssets, useUpload } from '@/lib/content';
import { Button, ErrorBox, PageHead, styles } from '@/ui/components';

export function Media() {
  const assets = useAssets();
  const upload = useUpload();
  const [copied, setCopied] = useState('');
  return (
    <>
      <PageHead title="Mídia">
        {can('EDITOR') && (
          <label className={styles.button.primary}>
            {upload.isPending ? 'Enviando…' : 'Enviar arquivo'}
            <input
              type="file"
              className={styles.fileInput}
              disabled={upload.isPending}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) upload.mutate(file);
                event.target.value = '';
              }}
            />
          </label>
        )}
      </PageHead>
      <ErrorBox error={assets.error ?? upload.error} />
      <p className={styles.muted}>
        As imagens daqui aparecem ao clicar em “Escolher imagem” no editor.
      </p>
      {assets.data?.items.length === 0 && (
        <p className={styles.muted}>
          Nenhum arquivo ainda.
          {can('EDITOR') && ' Envie o primeiro em “Enviar arquivo”.'}
        </p>
      )}
      <div className={styles.grid}>
        {(assets.data?.items ?? []).map((asset) => (
          <div key={asset.id} className={styles.card}>
            {asset.kind === 'IMAGE' && (
              <img
                src={asset.url}
                alt=""
                style={{
                  width: '100%',
                  aspectRatio: '16/9',
                  objectFit: 'cover',
                  borderRadius: 0,
                }}
              />
            )}
            <strong>{asset.originalFilename}</strong>
            <span className={styles.help}>
              {asset.mimeType} · {Math.round(asset.sizeBytes / 1024)} KB
            </span>
            <div>
              <Button
                onPress={() => {
                  void navigator.clipboard
                    .writeText(asset.url)
                    .then(() => setCopied(asset.id));
                }}
              >
                <Copy aria-hidden />
                {copied === asset.id ? 'Copiado' : 'Copiar endereço'}
              </Button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
