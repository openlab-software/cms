import { useQuery } from '@tanstack/react-query';
import { create } from 'zustand';
import type { PluginAdmin } from '@cms/plugin-sdk/admin';
import { pluginAdmins } from '@/generated/pluginAdmins';
import {
  api,
  type Brand,
  type Collection,
  type Installation,
  type JsonSchema,
  type PluginPackage,
} from './api';
import { can, currentSiteId } from './session';

/** Ação declarada no manifesto (contributes.actions), feita pelo backend do plugin. */
export interface PluginAction {
  key: string;
  label: string;
  description?: string;
  inputSchema?: JsonSchema;
  confirm?: string;
  view?: boolean;
  rowOf?: string;
}
/** Um plugin ativo, com o que o papel da pessoa permite ver e fazer nele. */
export interface Panel {
  id: string;
  pluginId: string;
  name: string;
  summary: string;
  description?: string;
  category: string;
  brand?: Brand;
  blocks: string[];
  pages: { title: string; path: string }[];
  actions: PluginAction[];
}
export const CATEGORIES: Record<string, string> = {
  CONTENT: 'Conteúdo',
  DATA: 'Dados',
  COMMERCE: 'Vendas e reservas',
  MARKETING: 'Marketing',
  ANALYTICS: 'Análise',
  INTEGRATION: 'Integração',
  UTILITY: 'Utilidades',
};

export const usePanels = () =>
  useQuery({ queryKey: ['panels'], queryFn: () => api<Panel[]>('/plugins/panels') });
export const useStore = () =>
  useQuery({
    queryKey: ['store'],
    enabled: can('ADMIN'),
    queryFn: () => api<PluginPackage[]>('/plugins/store'),
  });
export const useInstallations = () =>
  useQuery({
    queryKey: ['installations'],
    enabled: can('ADMIN'),
    queryFn: () => api<Installation[]>('/plugins/installations'),
  });
export const useCollections = () =>
  useQuery({
    queryKey: ['collections'],
    queryFn: () => api<Collection[]>('/collections'),
  });
/** Escrita no painel, como o blog; a que vem de uma API externa só dá para consultar. */
export const isEditable = ({ sourceKind }: Collection) => sourceKind === 'INTERNAL';

/** Telas próprias do plugin; só os do build trazem componentes. */
export const usePluginAdmin = (pluginId: string) =>
  useQuery({
    queryKey: ['plugin-admin', pluginId],
    staleTime: Infinity,
    queryFn: async (): Promise<PluginAdmin> =>
      (await pluginAdmins[pluginId]?.())?.default ?? {},
  });

/** O que instalar ou desinstalar muda no resto do painel. */
export const AFTER_INSTALL = ['installations', 'panels', 'pages', 'collections'];

/* ---------- atalhos no menu: cada pessoa escolhe os seus, neste navegador ---------- */

const pinsKey = () => `cms_pins:${currentSiteId()}`;
function readPins(): string[] {
  try {
    const pins: unknown = JSON.parse(localStorage.getItem(pinsKey()) ?? '[]');
    return Array.isArray(pins) ? pins.map(String) : [];
  } catch {
    return [];
  }
}
const usePinStore = create<{ pins: string[] | null }>(() => ({ pins: null }));
export function usePins() {
  const pins = usePinStore((state) => state.pins) ?? readPins();
  const toggle = (id: string) => {
    const next = pins.includes(id) ? pins.filter((other) => other !== id) : [...pins, id];
    localStorage.setItem(pinsKey(), JSON.stringify(next));
    usePinStore.setState({ pins: next });
  };
  return { pins, toggle };
}
