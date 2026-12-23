import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { toTimestamp } from '@cms/service-kit';
import { MediaService, type AssetRow } from '../application/media.service.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
@Controller()
export class AssetGrpcController {
  constructor(private readonly svc: MediaService) {}
  private msg(a: AssetRow) {
    return {
      id: a.id, siteId: a.siteId, folderId: a.folderId ?? '', kind: a.kind, originalFilename: a.originalFilename, mimeType: a.mimeType,
      sizeBytes: String(a.sizeBytes), width: a.width ?? 0, height: a.height ?? 0, focalX: Number(a.focalX ?? 0.5), focalY: Number(a.focalY ?? 0.5),
      title: a.title ?? '', defaultAlt: a.defaultAlt ?? '', localizations: [], tags: [], status: a.status, url: this.svc.publicUrl(a), variants: [],
      rowVersion: a.rowVersion,
    };
  }
  @GrpcMethod('AssetService', 'CreateUpload')
  async create(r: any) {
    const res = await this.svc.createUpload({ ...r, sizeBytes: Number(r.sizeBytes), actor: r.actor?.displayName || r.actor?.id });
    return { ...res, expiresAt: toTimestamp(res.expiresAt) };
  }
  @GrpcMethod('AssetService', 'CompleteUpload')
  async complete(r: { assetId: string }) { return { asset: this.msg(await this.svc.complete(r.assetId)) }; }
  @GrpcMethod('AssetService', 'GetAsset')
  async get(r: { assetId: string }) { return { asset: this.msg(await this.svc.get(r.assetId)) }; }
  @GrpcMethod('AssetService', 'ListAssets')
  async list(r: { siteId: string; search?: string; kind?: string; page?: { limit?: number } }) {
    const rows = await this.svc.list(r.siteId, r.search || undefined, r.kind || undefined, r.page?.limit || 60);
    return { assets: rows.map((a) => this.msg(a)), pageInfo: { nextCursor: '', totalEstimate: String(rows.length) } };
  }
  @GrpcMethod('AssetService', 'DeleteAsset')
  async remove(r: { assetId: string }) { await this.svc.remove(r.assetId); return {}; }
}
