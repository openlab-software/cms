// ARQUIVO GERADO por scripts/gen-plugin-blocks.mjs — não edite.
import type { PluginAdmin } from '@cms/plugin-sdk/admin';

export const pluginAdmins: Record<string, () => Promise<{ default: PluginAdmin }>> = {
  'cms.affiliates': () => import('@cms/plugin-affiliates/admin'),
  'cms.blog': () => import('@cms/plugin-blog/admin'),
  'cms.booking': () => import('@cms/plugin-booking/admin'),
  'cms.digital-menu': () => import('@cms/plugin-digital-menu/admin'),
  'cms.events': () => import('@cms/plugin-events/admin'),
  'cms.hotel': () => import('@cms/plugin-hotel/admin'),
  'cms.loyalty': () => import('@cms/plugin-loyalty/admin'),
  'cms.news': () => import('@cms/plugin-news/admin'),
  'cms.newsletter': () => import('@cms/plugin-newsletter/admin'),
  'cms.pdf-library': () => import('@cms/plugin-pdf-library/admin'),
  'cms.real-estate': () => import('@cms/plugin-real-estate/admin'),
  'cms.store': () => import('@cms/plugin-store/admin'),
  'cms.videos': () => import('@cms/plugin-videos/admin'),
};
