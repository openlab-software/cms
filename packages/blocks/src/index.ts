import type { ComponentType } from 'react';
import {
  Callout,
  Checklist,
  DataTable,
  Divider,
  Faq,
  Quote,
  Spacer,
  Timeline,
} from './content';
import { Countdown } from './countdown';
import { ButtonGroup, Contact, LinkList, SocialLinks, WhatsApp } from './links';
import { Carousel, Gallery, Logos, MapBlock, Video } from './media';
import { Newsletter } from './newsletter';
import type { BlockProps } from './shared';
import {
  CallToAction,
  Cards,
  Features,
  Hero,
  ImageText,
  Pricing,
  Stats,
  Steps,
  Team,
  Testimonials,
} from './showcase';
import { Tabs } from './tabs';

/**
 * Blocos do core em React: o mesmo componente desenha o bloco no site e no editor. O nome
 * e o formulário de cada um ficam no content-service (infrastructure/core-blocks.ts).
 * TABS, COUNTDOWN e NEWSLETTER precisam de JavaScript no site: também estão em ISLANDS,
 * em apps/site/scripts/gen-blocks.mjs.
 */
export const coreBlocks: Record<string, ComponentType<BlockProps>> = {
  SPACER: Spacer,
  DIVIDER: Divider,
  HERO: Hero,
  CALL_TO_ACTION: CallToAction,
  IMAGE_TEXT: ImageText,
  FEATURES: Features,
  CARDS: Cards,
  STEPS: Steps,
  STATS: Stats,
  TESTIMONIALS: Testimonials,
  PRICING: Pricing,
  TEAM: Team,
  COUNTDOWN: Countdown,
  QUOTE: Quote,
  FAQ: Faq,
  TABS: Tabs,
  TABLE: DataTable,
  CHECKLIST: Checklist,
  CALLOUT: Callout,
  TIMELINE: Timeline,
  GALLERY: Gallery,
  CAROUSEL: Carousel,
  LOGOS: Logos,
  VIDEO: Video,
  MAP: MapBlock,
  BUTTON_GROUP: ButtonGroup,
  LINK_LIST: LinkList,
  SOCIAL_LINKS: SocialLinks,
  WHATSAPP: WhatsApp,
  CONTACT: Contact,
  NEWSLETTER: Newsletter,
};
