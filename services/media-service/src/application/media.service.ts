import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, desc, eq, ilike, isNull } from 'drizzle-orm';
import {
  CreateBucketCommand, HeadBucketCommand, HeadObjectCommand, PutBucketPolicyCommand, PutObjectCommand, S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env, invalid, newId, notFound, precondition } from '@cms/service-kit';
import { DB, schema, type MediaDb } from '../infrastructure/db.js';

const { asset, assetUsage, outboxEvent } = schema;
export type AssetRow = typeof asset.$inferSelect;

const KIND = (mime: string) =>
  mime.startsWith('image/') ? 'IMAGE' : mime.startsWith('video/') ? 'VIDEO' : mime.startsWith('audio/') ? 'AUDIO'
    : mime.startsWith('font/') ? 'FONT' : ['application/pdf', 'text/plain', 'text/csv'].includes(mime) || mime.includes('officedocument') ? 'DOCUMENT' : 'OTHER';
const ALLOWED = /^(image\/(png|jpe?g|webp|avif|gif|svg\+xml)|video\/(mp4|webm)|audio\/(mpeg|ogg)|application\/pdf|text\/(plain|csv)|font\/(woff2?|ttf|otf))$/;

/**
 * Biblioteca de arquivos. O navegador envia direto ao object storage (URL pré-assinada); o serviço só
 * registra e confirma. No MVP não há geração de variantes (imgproxy entra depois) nem antivírus.
 */
@Injectable()
export class MediaService {
  private readonly bucket = env('S3_BUCKET', 'cms-media');
  private readonly internal = this.client(env('S3_ENDPOINT', 'http://localhost:9000'));
  private readonly publicClient = this.client(env('S3_PUBLIC_ENDPOINT', env('S3_ENDPOINT', 'http://localhost:9000')));

  private readonly log = new Logger(MediaService.name);
  constructor(@Inject(DB) private readonly db: MediaDb) {}

  /**
   * Garante o bucket com leitura pública dos objetos (o site serve as imagens direto do storage).
   * Feito pelo próprio serviço no boot para o docker-compose não depender de um container extra.
   */
  async ensureBucket(attempts = 30) {
    for (let i = 1; ; i++) {
      try {
        try {
          await this.internal.send(new HeadBucketCommand({ Bucket: this.bucket }));
        } catch (e) {
          if ((e as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode !== 404) throw e;
          await this.internal.send(new CreateBucketCommand({ Bucket: this.bucket }));
          this.log.log(`Bucket ${this.bucket} criado`);
        }
        await this.internal.send(new PutBucketPolicyCommand({
          Bucket: this.bucket,
          Policy: JSON.stringify({
            Version: '2012-10-17',
            Statement: [{ Effect: 'Allow', Principal: { AWS: ['*'] }, Action: ['s3:GetObject'], Resource: [`arn:aws:s3:::${this.bucket}/*`] }],
          }),
        }));
        return;
      } catch (e) {
        if (i >= attempts) { this.log.error(`Object storage indisponível: ${(e as Error).message}`); return; }
        await new Promise((r) => setTimeout(r, 2000));
      }
    }
  }

  private client(endpoint: string) {
    return new S3Client({
      endpoint, region: env('S3_REGION', 'us-east-1'), forcePathStyle: true,
      credentials: { accessKeyId: env('S3_ACCESS_KEY', 'minioadmin'), secretAccessKey: env('S3_SECRET_KEY', 'minioadmin') },
    });
  }

  publicUrl(a: AssetRow) {
    return `${env('MEDIA_PUBLIC_BASE_URL', `${env('S3_PUBLIC_ENDPOINT', 'http://localhost:9000')}/${this.bucket}`)}/${a.storageKey}`;
  }

  async createUpload(i: { siteId: string; folderId?: string; filename: string; mimeType: string; sizeBytes: number; checksumSha256: string; actor?: string }) {
    if (!ALLOWED.test(i.mimeType)) throw invalid(`Tipo de arquivo não permitido: ${i.mimeType}`);
    const max = Number(env('MEDIA_MAX_BYTES', String(50 * 1024 * 1024)));
    if (!i.sizeBytes || i.sizeBytes > max) throw invalid(`Arquivo deve ter até ${Math.round(max / 1048576)} MB`);
    if (!/^[a-f0-9]{64}$/.test(i.checksumSha256)) throw invalid('checksum_sha256 inválido');
    const [dup] = await this.db.select().from(asset).where(and(eq(asset.siteId, i.siteId), eq(asset.checksumSha256, i.checksumSha256), isNull(asset.deletedAt)));
    if (dup) return { assetId: dup.id, uploadUrl: '', expiresAt: null, existingAssetId: dup.id };
    const id = newId();
    const ext = (i.filename.split('.').pop() ?? 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) || 'bin';
    const slug = i.filename.replace(/\.[^.]+$/, '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'arquivo';
    const storageKey = `${i.siteId}/${id}/${slug}.${ext}`;
    await this.db.insert(asset).values({
      id, siteId: i.siteId, folderId: i.folderId || null, kind: KIND(i.mimeType), originalFilename: i.filename, publicSlug: slug,
      mimeType: i.mimeType, sizeBytes: i.sizeBytes, checksumSha256: i.checksumSha256, storageKey, status: 'UPLOADING', createdBy: i.actor,
    });
    const uploadUrl = await getSignedUrl(this.publicClient, new PutObjectCommand({
      Bucket: this.bucket, Key: storageKey, ContentType: i.mimeType, ContentLength: i.sizeBytes,
    }), { expiresIn: 900 });
    return { assetId: id, uploadUrl, expiresAt: new Date(Date.now() + 900_000), existingAssetId: '' };
  }

  async complete(id: string) {
    const a = await this.get(id);
    try {
      const head = await this.internal.send(new HeadObjectCommand({ Bucket: this.bucket, Key: a.storageKey }));
      if (Number(head.ContentLength) !== Number(a.sizeBytes)) throw precondition('Tamanho enviado difere do informado');
    } catch (e) {
      if ((e as { name?: string }).name === 'NotFound') throw precondition('Arquivo ainda não foi enviado');
      throw e;
    }
    await this.db.transaction(async (tx) => {
      await tx.update(asset).set({ status: 'READY', updatedAt: new Date() }).where(eq(asset.id, id));
      await tx.insert(outboxEvent).values({ id: newId(), aggregateType: 'asset', aggregateId: id, type: 'media.asset.ready', payload: { siteId: a.siteId, assetId: id } });
    });
    return this.get(id);
  }

  async get(id: string) {
    const [a] = await this.db.select().from(asset).where(and(eq(asset.id, id), isNull(asset.deletedAt)));
    if (!a) throw notFound('Arquivo');
    return a;
  }

  list(siteId: string, search?: string, kind?: string, limit = 60) {
    const conds = [eq(asset.siteId, siteId), isNull(asset.deletedAt), eq(asset.status, 'READY')];
    if (search) conds.push(ilike(asset.originalFilename, `%${search}%`));
    if (kind) conds.push(eq(asset.kind, kind as 'IMAGE'));
    return this.db.select().from(asset).where(and(...conds)).orderBy(desc(asset.createdAt)).limit(Math.min(limit, 200));
  }

  async remove(id: string) {
    const [used] = await this.db.select().from(assetUsage).where(eq(assetUsage.assetId, id)).limit(1);
    if (used) throw precondition('Arquivo em uso; remova as referências antes');
    await this.db.update(asset).set({ deletedAt: new Date() }).where(eq(asset.id, id));
  }
}
