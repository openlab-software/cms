import { useQuery } from '@tanstack/react-query';
import { Copy } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/lib/api';
import { can } from '@/lib/session';
import { useAssets, useUpload } from '@/lib/content';
import {
  Button,
  ErrorBox,
  PageHead,
  styles,
  Table,
  TableBody,
  TableHeader,
  Td,
  Th,
  Tr,
} from '@/ui/components';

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

export function Newsletter() {
  const subscribers = useQuery({
    queryKey: ['subscribers'],
    queryFn: () =>
      api<{
        items: {
          id: string;
          email: string;
          status: string;
          confirmedAt: string | null;
        }[];
      }>('/newsletter/subscribers'),
  });
  return (
    <>
      <PageHead title="Newsletter" />
      <ErrorBox error={subscribers.error} />
      <Table>
        <TableHeader>
          <Tr>
            <Th>E-mail</Th>
            <Th>Situação</Th>
            <Th>Confirmado em</Th>
          </Tr>
        </TableHeader>
        <TableBody>
          {(subscribers.data?.items ?? []).map((item) => (
            <Tr key={item.id}>
              <Td>{item.email}</Td>
              <Td>{item.status}</Td>
              <Td>
                {item.confirmedAt
                  ? new Date(item.confirmedAt).toLocaleString('pt-BR')
                  : '—'}
              </Td>
            </Tr>
          ))}
        </TableBody>
      </Table>
    </>
  );
}
