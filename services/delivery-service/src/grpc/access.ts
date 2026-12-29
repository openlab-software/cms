import type { AccessRules } from '@cms/service-kit';

/** O site público não tem login: tudo aqui já está publicado. */
export const deliveryAccess: AccessRules = {
  'DeliveryService.ResolveRoute': 'public',
  'DeliveryService.ResolveDataSource': 'public',
  'DeliveryService.GetSitemap': 'public',
  'DeliveryService.GetRobots': 'public',
};
