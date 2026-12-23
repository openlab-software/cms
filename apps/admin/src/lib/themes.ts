import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { api, type Theme } from './api';

const listOptions = {
  queryKey: ['themes'],
  queryFn: async () => (await api<{ items: Theme[] }>('/content/theme')).items,
};

export const useThemes = () => useQuery(listOptions);
/** Tema em uso no site: o canvas do editor de páginas usa os valores publicados dele. */
export const useActiveTheme = () =>
  useQuery({
    ...listOptions,
    select: (themes) => themes.find((theme) => theme.attributes.isDefault),
  });
export function useRefreshThemes() {
  const queryClient = useQueryClient();
  return useCallback(
    () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['themes'] }),
        queryClient.invalidateQueries({ queryKey: ['versions', 'theme'] }),
      ]),
    [queryClient],
  );
}

/** Publica o rascunho, se houver, e põe o tema em uso no site. */
export async function putThemeOnSite(themeId: string, draftVersionId?: string) {
  if (draftVersionId) await publishTheme(draftVersionId);
  await api(`/content/theme/${themeId}`, {
    method: 'PATCH',
    body: { attributes: { isDefault: true } },
  });
}
export const publishTheme = (versionId: string) =>
  api(`/versions/theme/${versionId}/transitions`, {
    method: 'POST',
    body: { action: 'PUBLISH' },
  });
