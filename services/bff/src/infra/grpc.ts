import { grpcClient } from '@cms/service-kit';

const CONTENT = 'CONTENT_GRPC_URL',
  CATALOG = 'CATALOG_GRPC_URL',
  MEDIA = 'MEDIA_GRPC_URL',
  ENGAGEMENT = 'ENGAGEMENT_GRPC_URL',
  ANALYTICS = 'ANALYTICS_GRPC_URL',
  INTEGRATION = 'INTEGRATION_GRPC_URL',
  PLUGIN = 'PLUGIN_GRPC_URL',
  DELIVERY = 'DELIVERY_GRPC_URL',
  IDENTITY = 'IDENTITY_GRPC_URL';

/**
 * Clientes gRPC dos serviços internos. O BFF é a única porta HTTP/REST para o site e o
 * admin.
 */
export const rpc = {
  sites: () => grpcClient('cms.content.v1.SiteService', CONTENT, 'localhost:50051'),
  pages: () => grpcClient('cms.content.v1.PageService', CONTENT, 'localhost:50051'),
  publishing: () =>
    grpcClient('cms.content.v1.PublishingService', CONTENT, 'localhost:50051'),
  blockTypes: () =>
    grpcClient('cms.content.v1.BlockTypeService', CONTENT, 'localhost:50051'),
  contentItems: () =>
    grpcClient('cms.content.v1.ContentItemService', CONTENT, 'localhost:50051'),
  redirects: () =>
    grpcClient('cms.content.v1.RedirectService', CONTENT, 'localhost:50051'),
  workflows: () =>
    grpcClient('cms.content.v1.WorkflowService', CONTENT, 'localhost:50051'),
  collections: () =>
    grpcClient('cms.catalog.v1.CollectionService', CATALOG, 'localhost:50052'),
  items: () => grpcClient('cms.catalog.v1.ItemService', CATALOG, 'localhost:50052'),
  dataSources: () =>
    grpcClient('cms.catalog.v1.DataSourceService', CATALOG, 'localhost:50052'),
  assets: () => grpcClient('cms.media.v1.AssetService', MEDIA, 'localhost:50053'),
  newsletter: () =>
    grpcClient('cms.engagement.v1.NewsletterService', ENGAGEMENT, 'localhost:50054'),
  ingest: () =>
    grpcClient('cms.analytics.v1.IngestService', ANALYTICS, 'localhost:50055'),
  metrics: () =>
    grpcClient('cms.analytics.v1.MetricsService', ANALYTICS, 'localhost:50055'),
  connectors: () =>
    grpcClient('cms.integration.v1.ConnectorService', INTEGRATION, 'localhost:50056'),
  connections: () =>
    grpcClient('cms.integration.v1.ConnectionService', INTEGRATION, 'localhost:50056'),
  mappings: () =>
    grpcClient('cms.integration.v1.MappingService', INTEGRATION, 'localhost:50056'),
  plugins: () =>
    grpcClient('cms.plugin.v1.PluginStoreService', PLUGIN, 'localhost:50057'),
  delivery: () =>
    grpcClient('cms.delivery.v1.DeliveryService', DELIVERY, 'localhost:50058'),
  access: () => grpcClient('cms.identity.v1.AccessService', IDENTITY, 'localhost:50059'),
  users: () => grpcClient('cms.identity.v1.UserService', IDENTITY, 'localhost:50059'),
};
