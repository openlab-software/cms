import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { pickForSlot } from '@cms/layout-engine';
import { api, type Asset, type Fragment, type Page } from './api';

export const siteUrl = () =>
  (import.meta.env.VITE_SITE_URL ?? 'http://localhost:4321').replace(/\/$/, '');
/** Nome que a pessoa reconhece: o título; sem ele, o endereço. */
export const pageName = (page: Page) =>
  page.title ||
  (page.routes[0]?.fullPath === '/' ? 'Página inicial' : page.routes[0]?.fullPath) ||
  '(sem endereço)';

export const usePages = () =>
  useQuery({
    queryKey: ['pages'],
    queryFn: () => api<{ items: Page[] }>('/pages?limit=500'),
  });
/**
 * Páginas com endereço próprio (as de rota com parâmetro, como /cursos/:slug, não dão
 * para escolher).
 */
export function usePageOptions() {
  const pages = usePages();
  const options = (pages.data?.items ?? [])
    .filter((page) => page.routes[0] && !page.routes[0].isPattern)
    .map((page) => ({
      id: page.id,
      path: page.routes[0].fullPath,
      label: pageName(page),
      hint:
        `${page.routes[0].fullPath}` +
        (page.publishedVersion ? '' : ' · ainda não publicada'),
    }));
  return { options, isLoading: pages.isLoading, error: pages.error };
}
export const useFragments = () =>
  useQuery({
    queryKey: ['fragments'],
    queryFn: () => api<{ items: Fragment[] }>('/content/fragment'),
  });
/** O fragmento que o site põe nesse endereço, pela mesma regra do delivery-service. */
export const fragmentInSlot = (
  fragments: Fragment[],
  slot: 'header' | 'footer',
  path: string,
) =>
  pickForSlot(
    fragments.filter((fragment) => fragment.publishedVersion),
    (fragment) => fragment.attributes.placement,
    slot,
    path,
  );
export const useAssets = () =>
  useQuery({
    queryKey: ['assets'],
    queryFn: () => api<{ items: Asset[] }>('/media/assets'),
  });

async function sha256(file: File) {
  const buffer = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return [...new Uint8Array(buffer)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}
/**
 * Envio direto ao object storage com URL pré-assinada; o media-service só registra e
 * confirma.
 * Devolve o id do arquivo.
 */
export function useUpload() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => {
      const ticket = await api<{
        assetId: string;
        uploadUrl: string;
        existingAssetId: string;
      }>('/media/uploads', {
        method: 'POST',
        body: {
          filename: file.name,
          mimeType: file.type || 'application/octet-stream',
          sizeBytes: file.size,
          checksumSha256: await sha256(file),
        },
      });
      if (ticket.existingAssetId) return ticket.existingAssetId;
      const put = await fetch(ticket.uploadUrl, {
        method: 'PUT',
        body: file,
        headers: { 'content-type': file.type },
      });
      if (!put.ok) throw new Error(`Falha no envio ao armazenamento (${put.status})`);
      await api(`/media/uploads/${ticket.assetId}/complete`, { method: 'POST' });
      return ticket.assetId;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['assets'] }),
  });
}
