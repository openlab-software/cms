import { requestSite, type AccessRules } from '@cms/service-kit';

export const analyticsAccess: AccessRules = {
  'IngestService.IngestBatch': 'public',
  'MetricsService.GetOverview': requestSite,
};
