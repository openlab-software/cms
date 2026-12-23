import { grpcClient } from '@cms/service-kit';

const C = 'CONTENT_GRPC_URL', CAT = 'CATALOG_GRPC_URL', M = 'MEDIA_GRPC_URL', E = 'ENGAGEMENT_GRPC_URL',
  A = 'ANALYTICS_GRPC_URL', I = 'INTEGRATION_GRPC_URL', P = 'PLUGIN_GRPC_URL', D = 'DELIVERY_GRPC_URL';

/** Clientes gRPC dos serviços internos. O BFF é a única porta HTTP/REST para o site e o admin. */
export const rpc = {
  sites: () => grpcClient('cms.content.v1.SiteService', C, 'localhost:50051'),
  pages: () => grpcClient('cms.content.v1.PageService', C, 'localhost:50051'),
  publishing: () => grpcClient('cms.content.v1.PublishingService', C, 'localhost:50051'),
  blockTypes: () => grpcClient('cms.content.v1.BlockTypeService', C, 'localhost:50051'),
  contentItems: () => grpcClient('cms.content.v1.ContentItemService', C, 'localhost:50051'),
  redirects: () => grpcClient('cms.content.v1.RedirectService', C, 'localhost:50051'),
  workflows: () => grpcClient('cms.content.v1.WorkflowService', C, 'localhost:50051'),
  collections: () => grpcClient('cms.catalog.v1.CollectionService', CAT, 'localhost:50052'),
  items: () => grpcClient('cms.catalog.v1.ItemService', CAT, 'localhost:50052'),
  dataSources: () => grpcClient('cms.catalog.v1.DataSourceService', CAT, 'localhost:50052'),
  assets: () => grpcClient('cms.media.v1.AssetService', M, 'localhost:50053'),
  newsletter: () => grpcClient('cms.engagement.v1.NewsletterService', E, 'localhost:50054'),
  ingest: () => grpcClient('cms.analytics.v1.IngestService', A, 'localhost:50055'),
  metrics: () => grpcClient('cms.analytics.v1.MetricsService', A, 'localhost:50055'),
  connectors: () => grpcClient('cms.integration.v1.ConnectorService', I, 'localhost:50056'),
  connections: () => grpcClient('cms.integration.v1.ConnectionService', I, 'localhost:50056'),
  mappings: () => grpcClient('cms.integration.v1.MappingService', I, 'localhost:50056'),
  plugins: () => grpcClient('cms.plugin.v1.PluginStoreService', P, 'localhost:50057'),
  delivery: () => grpcClient('cms.delivery.v1.DeliveryService', D, 'localhost:50058'),
};
