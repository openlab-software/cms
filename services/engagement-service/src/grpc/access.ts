import { requestSite, type AccessRules } from '@cms/service-kit';

export const engagementAccess: AccessRules = {
  'NewsletterService.Subscribe': 'public',
  'NewsletterService.ConfirmSubscription': 'public',
  'NewsletterService.ListSubscribers': requestSite,
};
