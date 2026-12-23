import { Module } from '@nestjs/common';
import { BlockTypesService } from './application/block-types.service.js';
import { FragmentsService } from './application/fragments.service.js';
import { PagesService } from './application/pages.service.js';
import { RedirectsService } from './application/redirects.service.js';
import { SiteService } from './application/site.service.js';
import { SnapshotsService } from './application/snapshots.service.js';
import { ThemesService } from './application/themes.service.js';
import { VersionsService } from './application/versions.service.js';
import { WorkflowService } from './application/workflow.service.js';
import {
  BlockTypeGrpcController,
  ContentItemGrpcController,
  PageGrpcController,
  PublishingGrpcController,
  RedirectGrpcController,
  SiteGrpcController,
  SnapshotGrpcController,
  WorkflowGrpcController,
} from './grpc/content.controllers.js';
import { dbProvider } from './infrastructure/db.js';

@Module({
  controllers: [
    SiteGrpcController,
    PageGrpcController,
    PublishingGrpcController,
    BlockTypeGrpcController,
    SnapshotGrpcController,
    WorkflowGrpcController,
    ContentItemGrpcController,
    RedirectGrpcController,
  ],
  providers: [
    dbProvider,
    SiteService,
    BlockTypesService,
    WorkflowService,
    VersionsService,
    PagesService,
    SnapshotsService,
    FragmentsService,
    RedirectsService,
    ThemesService,
  ],
})
export class AppModule {}
