import { Input } from '@openlab-ui/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type Asset } from '@/lib/api';
import { ErrorBox, PageHead, styles, Table, TableBody, TableHeader, Td, Th, Tr } from '@/ui/components';

async function sha256(file: File) {
  const buffer = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Upload direto ao object storage com URL pré-assinada; o media-service só registra e confirma. */
export function Media() {
  const queryClient = useQueryClient();
  const assets = useQuery({ queryKey: ['assets'], queryFn: () => api<{ items: Asset[] }>('/media/assets') });
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const ticket = await api<{ assetId: string; uploadUrl: string; existingAssetId: string }>('/media/uploads', {
        method: 'POST', body: { filename: file.name, mimeType: file.type || 'application/octet-stream', sizeBytes: file.size, checksumSha256: await sha256(file) },
      });
      if (ticket.existingAssetId) return;
      const put = await fetch(ticket.uploadUrl, { method: 'PUT', body: file, headers: { 'content-type': file.type } });
      if (!put.ok) throw new Error(`Falha no envio ao armazenamento (${put.status})`);
      await api(`/media/uploads/${ticket.assetId}/complete`, { method: 'POST' });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['assets'] }),
  });
  return (
    <>
      <PageHead title="Mídia">
        <label className={styles.button.primary}>
          {upload.isPending ? 'Enviando…' : 'Enviar arquivo'}
          <input type="file" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) upload.mutate(file); event.target.value = ''; }} />
        </label>
      </PageHead>
      <ErrorBox error={assets.error ?? upload.error} />
      <p className={styles.muted}>Copie a URL e use no bloco Imagem. (Seletor de mídia integrado ao editor entra na próxima etapa.)</p>
      <div className={styles.grid}>
        {(assets.data?.items ?? []).map((asset) => (
          <div key={asset.id} className={styles.card}>
            {asset.kind === 'IMAGE' && <img src={asset.url} alt="" style={{ width: '100%', aspectRatio: '16/9', objectFit: 'cover', borderRadius: 0 }} />}
            <strong>{asset.originalFilename}</strong>
            <span className={styles.help}>{asset.mimeType} · {Math.round(asset.sizeBytes / 1024)} KB</span>
            <Input readOnly value={asset.url} onFocus={(event) => event.target.select()} aria-label="URL do arquivo" />
          </div>
        ))}
      </div>
    </>
  );
}

export function Newsletter() {
  const subscribers = useQuery({ queryKey: ['subscribers'], queryFn: () => api<{ items: { id: string; email: string; status: string; confirmedAt: string | null }[] }>('/newsletter/subscribers') });
  return (
    <>
      <PageHead title="Newsletter" />
      <ErrorBox error={subscribers.error} />
      <Table>
        <TableHeader><Tr><Th>E-mail</Th><Th>Situação</Th><Th>Confirmado em</Th></Tr></TableHeader>
        <TableBody>{(subscribers.data?.items ?? []).map((item) => <Tr key={item.id}><Td>{item.email}</Td><Td>{item.status}</Td><Td>{item.confirmedAt ? new Date(item.confirmedAt).toLocaleString('pt-BR') : '—'}</Td></Tr>)}</TableBody>
      </Table>
    </>
  );
}
