import {
  DEFAULT_THEME,
  sameTheme,
  THEME_CATEGORIES,
  THEME_PRESETS,
  type ThemeCategory,
  type ThemePreset,
  type ThemeTokens,
} from '@cms/layout-engine';
import { useMutation } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { ThemeMiniature, ThemeSwatches } from '@/editor/ThemeControls';
import { api, type Theme } from '@/lib/api';
import { can, canChange } from '@/lib/session';
import { putThemeOnSite, useRefreshThemes, useThemes } from '@/lib/themes';
import {
  ask,
  Badge,
  Button,
  ErrorBox,
  Field,
  PageHead,
  SelectField,
  styles,
  Table,
  TableBody,
  TableHeader,
  Tabs,
  Td,
  Th,
  Tr,
} from '@/ui/components';

type Category = 'ALL' | ThemeCategory;
const CATEGORIES: [Category, string][] = [
  ['ALL', 'Todos'],
  ...(Object.entries(THEME_CATEGORIES) as [ThemeCategory, string][]),
];
const tokensOf = (theme: Theme): ThemeTokens =>
  theme.attributes.draftTokens ?? theme.attributes.publishedTokens ?? DEFAULT_THEME;
const createTheme = (name: string, tokens?: ThemeTokens) =>
  api<Theme>('/content/theme', {
    method: 'POST',
    body: { name, attributes: { tokens } },
  });

/**
 * Temas do site: os do usuário (um em uso, os outros guardados), o catálogo de prontos e
 * a criação de um próprio.
 */
export function Themes() {
  const navigate = useNavigate();
  const refresh = useRefreshThemes();
  const themes = useThemes();
  const [name, setName] = useState('');
  const [base, setBase] = useState('default');
  const [category, setCategory] = useState<Category>('ALL');
  const items = themes.data ?? [];
  const bases = [
    { value: 'default', label: 'Tema padrão', tokens: DEFAULT_THEME },
    ...items.map((theme) => ({
      value: theme.id,
      label: `Cópia de: ${theme.name}`,
      tokens: tokensOf(theme),
    })),
  ];
  const open = (theme: Theme) => {
    void refresh();
    void navigate({ to: '/temas/$themeId', params: { themeId: theme.id } });
  };
  /**
   * "Editorial", depois "Editorial 2"…: o mesmo tema pronto pode virar vários temas do
   * usuário.
   */
  const freeName = (wanted: string) => {
    const taken = new Set(items.map((theme) => theme.name));
    let candidate = wanted;
    for (let copy = 2; taken.has(candidate); copy++) candidate = `${wanted} ${copy}`;
    return candidate;
  };
  const create = useMutation({
    mutationFn: () =>
      createTheme(name, bases.find((option) => option.value === base)?.tokens),
    onSuccess: open,
  });
  const customize = useMutation({
    mutationFn: (preset: ThemePreset) =>
      createTheme(freeName(preset.name), preset.tokens),
    onSuccess: open,
  });
  const activatePreset = useMutation({
    mutationFn: async (preset: ThemePreset) => {
      // quem já tem este tema sem alterações volta para ele, em vez de juntar cópias
      // iguais
      const theme =
        items.find((candidate) => sameTheme(tokensOf(candidate), preset.tokens)) ??
        (await createTheme(freeName(preset.name), preset.tokens));
      await putThemeOnSite(theme.id, theme.draftVersion?.id);
    },
    onSettled: refresh,
  });
  const activate = useMutation({
    mutationFn: (theme: Theme) => putThemeOnSite(theme.id, theme.draftVersion?.id),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/content/theme/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });
  const busy =
    themes.isLoading ||
    activate.isPending ||
    activatePreset.isPending ||
    customize.isPending ||
    remove.isPending;
  const inUse = items.find((theme) => theme.attributes.isDefault)?.attributes
    .publishedTokens;
  return (
    <>
      <PageHead title="Temas" />
      <p className={styles.muted}>
        Cores, fontes, espaços e cantos do site inteiro. Escolha um tema pronto do
        catálogo ou personalize o seu.
      </p>
      <ErrorBox
        error={
          themes.error ??
          activate.error ??
          activatePreset.error ??
          customize.error ??
          remove.error
        }
      />
      {activatePreset.isSuccess && (
        <div className={styles.alert.ok} role="status">
          O site já está com o tema {activatePreset.variables.name}.
        </div>
      )}
      <h2>Seus temas</h2>
      <Table>
        <TableHeader>
          <Tr>
            <Th>Nome</Th>
            <Th>Cores</Th>
            <Th>Situação</Th>
            <Th />
          </Tr>
        </TableHeader>
        <TableBody>
          {themes.isLoading && (
            <Tr>
              <Td colSpan={4}>
                <span className={styles.muted}>Carregando…</span>
              </Td>
            </Tr>
          )}
          {items.map((theme) => (
            <Tr key={theme.id}>
              <Td>
                <Link to="/temas/$themeId" params={{ themeId: theme.id }}>
                  {theme.name}
                </Link>
              </Td>
              <Td>
                <ThemeSwatches tokens={tokensOf(theme)} />
              </Td>
              <Td>
                <div className={styles.row}>
                  {theme.attributes.isDefault ? (
                    <Badge tone="ok">Em uso</Badge>
                  ) : (
                    <Badge>Guardado</Badge>
                  )}
                  {theme.draftVersion && (
                    <Badge tone="warn">
                      {theme.publishedVersion ? 'Alterações não publicadas' : 'Rascunho'}
                    </Badge>
                  )}
                </div>
              </Td>
              <Td>
                {!theme.attributes.isDefault && (
                  <div className={styles.row}>
                    {can('PUBLISHER') && (
                      <Button
                        isDisabled={busy}
                        onPress={() =>
                          ask(
                            `Usar o tema ${theme.name} no site?`,
                            () => activate.mutate(theme),
                            {
                              action: 'Usar no site',
                              danger: false,
                              detail:
                                'O visual do site inteiro muda na hora.' +
                                (theme.draftVersion
                                  ? ' O rascunho deste tema será publicado.'
                                  : ''),
                            },
                          )
                        }
                      >
                        Usar no site
                      </Button>
                    )}
                    {canChange(theme) && (
                      <Button
                        variant="ghost"
                        isDisabled={busy}
                        onPress={() =>
                          ask(`Excluir o tema ${theme.name}?`, () =>
                            remove.mutate(theme.id),
                          )
                        }
                      >
                        Excluir
                      </Button>
                    )}
                  </div>
                )}
              </Td>
            </Tr>
          ))}
        </TableBody>
      </Table>
      <h2>Catálogo de temas prontos</h2>
      <Tabs
        label="Categorias do catálogo"
        value={category}
        onChange={setCategory}
        panelId="catalogo"
        items={CATEGORIES}
      />
      <div
        className={styles.grid}
        id="catalogo"
        role="tabpanel"
        aria-label="Temas prontos"
      >
        {THEME_PRESETS.filter(
          (preset) => category === 'ALL' || preset.category === category,
        ).map((preset) => {
          const active = sameTheme(inUse, preset.tokens);
          return (
            <article
              key={preset.code}
              className={styles.card}
              style={{ gridTemplateRows: 'auto 1fr auto', alignContent: 'stretch' }}
              aria-label={`Tema ${preset.name}`}
            >
              <ThemeMiniature tokens={preset.tokens} />
              <div>
                <div className={styles.row}>
                  <h3>{preset.name}</h3>
                  {active && <Badge tone="ok">Em uso</Badge>}
                </div>
                <p className={styles.help}>{preset.description}</p>
              </div>
              <div className={styles.row}>
                {!active && can('PUBLISHER') && (
                  <Button
                    variant="primary"
                    isDisabled={busy}
                    onPress={() =>
                      ask(
                        `Usar o tema ${preset.name} no site?`,
                        () => activatePreset.mutate(preset),
                        {
                          action: 'Usar no site',
                          danger: false,
                          detail:
                            'O visual do site inteiro muda na hora. O tema atual fica ' +
                            'guardado em Seus temas.',
                        },
                      )
                    }
                  >
                    Usar no site
                  </Button>
                )}
                {can('EDITOR') && (
                  <Button isDisabled={busy} onPress={() => customize.mutate(preset)}>
                    Personalizar
                  </Button>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {can('EDITOR') && (
        <form
          className={styles.card}
          onSubmit={(event) => {
            event.preventDefault();
            create.mutate();
          }}
        >
          <h2>Criar o seu próprio</h2>
          <div className={styles.grid}>
            <Field label="Nome" value={name} onChange={setName} isRequired />
            <SelectField
              label="Começar de"
              value={base}
              onChange={setBase}
              options={bases}
              description="Nada muda no site até você usar o tema."
            />
          </div>
          <div>
            <Button
              type="submit"
              variant="primary"
              isDisabled={!name.trim() || create.isPending}
            >
              Criar e personalizar
            </Button>
          </div>
          <ErrorBox error={create.error} />
        </form>
      )}
    </>
  );
}
