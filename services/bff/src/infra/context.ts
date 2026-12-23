import { BadRequestException } from '@nestjs/common';
import { cached } from '@cms/service-kit';
import { rpc } from './grpc.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Site da requisição do admin: cabeçalho X-Site-Id ou, sem ele, o único site existente.
 */
export async function siteIdFrom(header?: string): Promise<string> {
  if (header) {
    if (!UUID_RE.test(header)) throw new BadRequestException('X-Site-Id inválido');
    return header;
  }
  const { value } = await cached(
    'bff:default-site',
    60,
    async () => (await rpc.sites().GetSite({ siteId: '' })).site.id as string,
  );
  return value;
}

/** Ainda sem autenticação: o ator é um texto livre informado pelo admin (X-CMS-Actor). */
export const actor = (header?: string) => {
  const name = (header ?? 'admin').slice(0, 120);
  return { id: name, displayName: name };
};
