import { Input } from '@openlab-ui/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type Asset } from '../lib/api';
import { ErrorBox, PageHead, s, Table, TableBody, TableHeader, Td, Th, Tr } from '../ui/components';

async function sha256(file: File) {
  const buf = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Upload direto ao object storage com URL pré-assinada; o media-service só registra e confirma. */
export function Media() {
  const qc = useQueryClient();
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
    onSuccess: () => qc.invalidateQueries({ queryKey: ['assets'] }),
  });
  return (
    <>
      <PageHead title="Mídia">
        <label className={s.btn.primary}>
          {upload.isPending ? 'Enviando…' : 'Enviar arquivo'}
          <input type="file" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) upload.mutate(f); e.target.value = ''; }} />
        </label>
      </PageHead>
      <ErrorBox error={assets.error ?? upload.error} />
      <p className={s.muted}>Copie a URL e use no bloco Imagem. (Seletor de mídia integrado ao editor entra na próxima etapa.)</p>
      <div className={s.grid}>
        {(assets.data?.items ?? []).map((a) => (
          <div key={a.id} className={s.card}>
            {a.kind === 'IMAGE' && <img src={a.url} alt="" style={{ width: '100%', aspectRatio: '16/9', objectFit: 'cover', borderRadius: 0 }} />}
            <strong>{a.originalFilename}</strong>
            <span className={s.help}>{a.mimeType} · {Math.round(a.sizeBytes / 1024)} KB</span>
            <Input readOnly value={a.url} onFocus={(e) => e.target.select()} aria-label="URL do arquivo" />
          </div>
        ))}
      </div>
    </>
  );
}

export function Newsletter() {
  const subs = useQuery({ queryKey: ['subscribers'], queryFn: () => api<{ items: { id: string; email: string; status: string; confirmedAt: string | null }[] }>('/newsletter/subscribers') });
  return (
    <>
      <PageHead title="Newsletter" />
      <ErrorBox error={subs.error} />
      <Table>
        <TableHeader><Tr><Th>E-mail</Th><Th>Situação</Th><Th>Confirmado em</Th></Tr></TableHeader>
        <TableBody>{(subs.data?.items ?? []).map((x) => <Tr key={x.id}><Td>{x.email}</Td><Td>{x.status}</Td><Td>{x.confirmedAt ? new Date(x.confirmedAt).toLocaleString('pt-BR') : '—'}</Td></Tr>)}</TableBody>
      </Table>
    </>
  );
}
