import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { toTimestamp } from '@cms/service-kit';
import { MediaService, type AssetRow } from '#application/media.service.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
@Controller()
export class AssetGrpcController {
  constructor(private readonly service: MediaService) {}
  private toMessage(assetRow: AssetRow) {
    return {
      id: assetRow.id,
      siteId: assetRow.siteId,
      folderId: assetRow.folderId ?? '',
      kind: assetRow.kind,
      originalFilename: assetRow.originalFilename,
      mimeType: assetRow.mimeType,
      sizeBytes: String(assetRow.sizeBytes),
      width: assetRow.width ?? 0,
      height: assetRow.height ?? 0,
      focalX: Number(assetRow.focalX ?? 0.5),
      focalY: Number(assetRow.focalY ?? 0.5),
      title: assetRow.title ?? '',
      defaultAlt: assetRow.defaultAlt ?? '',
      localizations: [],
      tags: [],
      status: assetRow.status,
      url: this.service.publicUrl(assetRow),
      variants: [],
      rowVersion: assetRow.rowVersion,
    };
  }
  @GrpcMethod('AssetService', 'CreateUpload')
  async create(request: any) {
    const result = await this.service.createUpload({
      ...request,
      sizeBytes: Number(request.sizeBytes),
      actor: request.actor?.displayName || request.actor?.id,
    });
    return { ...result, expiresAt: toTimestamp(result.expiresAt) };
  }
  @GrpcMethod('AssetService', 'CompleteUpload')
  async complete(request: { assetId: string }) {
    return { asset: this.toMessage(await this.service.complete(request.assetId)) };
  }
  @GrpcMethod('AssetService', 'GetAsset')
  async get(request: { assetId: string }) {
    return { asset: this.toMessage(await this.service.get(request.assetId)) };
  }
  @GrpcMethod('AssetService', 'ListAssets')
  async list(request: {
    siteId: string;
    search?: string;
    kind?: string;
    page?: { limit?: number };
  }) {
    const rows = await this.service.list(
      request.siteId,
      request.search || undefined,
      request.kind || undefined,
      request.page?.limit || 60,
    );
    return {
      assets: rows.map((assetRow) => this.toMessage(assetRow)),
      pageInfo: { nextCursor: '', totalEstimate: String(rows.length) },
    };
  }
  @GrpcMethod('AssetService', 'DeleteAsset')
  async remove(request: { assetId: string }) {
    await this.service.remove(request.assetId);
    return {};
  }
}
