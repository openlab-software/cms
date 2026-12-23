// ARQUIVO GERADO por scripts/gen-plugin-blocks.mjs — não edite.
/* eslint-disable @typescript-eslint/no-explicit-any */
import type { ComponentType } from 'react';
import '@cms/plugin-courses/site/styles.css';
import pluginBlock0 from '@cms/plugin-courses/site/course-list';
import pluginBlock1 from '@cms/plugin-courses/site/course-detail';

export const pluginBlocks: Record<string, ComponentType<any>> = {
  'cms.courses/course-list': pluginBlock0.component as ComponentType<any>,
  'cms.courses/course-detail': pluginBlock1.component as ComponentType<any>,
};
