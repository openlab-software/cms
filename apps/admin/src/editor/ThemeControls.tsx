import {
  DEFAULT_THEME,
  sameTheme,
  THEME_PRESETS,
  THEME_TOKENS,
  themeColorScheme,
  themeContrastWarnings,
  themeTokenError,
  themeVariables,
  type ThemeTokenDefinition,
  type ThemeTokenGroup,
  type ThemeTokens,
} from '@cms/layout-engine';
import { useEffect, useState, type CSSProperties } from 'react';
import { Field, SelectField, styles } from '@/ui/components';
import { OptionField, RangeField } from '@/ui/fields';
import * as css from './editor.css';
import './siteFonts';

const GROUPS: [ThemeTokenGroup, string][] = [
  ['COLOR', 'Cores'],
  ['TYPOGRAPHY', 'Texto'],
  ['SPACING', 'Espaços'],
  ['RADIUS', 'Cantos'],
];
const SWATCH_KEYS = [
  'color.background',
  'color.surface',
  'color.border',
  'color.text',
  'color.primary',
];

/** Resumo visual das cores de um tema. */
export const ThemeSwatches = ({ tokens }: { tokens: ThemeTokens }) => (
  <span className={css.swatches} aria-hidden>
    {SWATCH_KEYS.map((key) => (
      <span key={key} style={{ background: tokens[key] }} />
    ))}
  </span>
);

/** Página em miniatura com o tema aplicado: mostra fontes, cores e cantos juntos. */
export const ThemeMiniature = ({ tokens }: { tokens: ThemeTokens }) => (
  <div
    className={css.miniature}
    style={
      {
        ...themeVariables(tokens),
        colorScheme: themeColorScheme(tokens),
      } as CSSProperties
    }
    aria-hidden
  >
    <div className={css.miniatureHeader}>
      <strong>Seu site</strong>
      <span>Início</span>
    </div>
    <div className={css.miniatureBody}>
      <div className={css.miniatureTitle}>Um título bonito</div>
      <div>
        Texto da página, com um <span className={css.miniatureLink}>link</span>.
      </div>
      <div className={css.miniatureMuted}>Texto secundário</div>
      <span className={css.miniatureButton}>Saiba mais</span>
    </div>
  </div>
);

/**
 * Catálogo dentro do editor: aplica os valores do tema pronto ao que está sendo editado
 * (dá para desfazer).
 */
export function PresetPicker({
  tokens,
  disabled,
  onChange,
}: {
  tokens: ThemeTokens;
  disabled: boolean;
  onChange: (tokens: ThemeTokens) => void;
}) {
  return (
    <div className={css.stack}>
      <p className={styles.help}>
        Escolha um tema pronto e ajuste o que quiser em Personalizar. Os valores atuais
        são trocados; use Desfazer para voltar.
      </p>
      <div className={css.presetGrid}>
        {THEME_PRESETS.map((preset) => (
          <button
            key={preset.code}
            type="button"
            className={css.preset}
            title={preset.description}
            aria-pressed={sameTheme(tokens, preset.tokens)}
            disabled={disabled}
            onClick={() => onChange(preset.tokens)}
          >
            <ThemeSwatches tokens={preset.tokens} />
            {preset.name}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Formulário do tema, montado a partir de THEME_TOKENS: opção nova no motor aparece aqui
 * sozinha.
 */
export function ThemeControls({
  tokens,
  disabled,
  onChange,
}: {
  tokens: ThemeTokens;
  disabled: boolean;
  onChange: (tokens: ThemeTokens) => void;
}) {
  const warnings = themeContrastWarnings(tokens);
  return (
    <div className={css.stack}>
      {GROUPS.map(([group, title]) => (
        <section key={group} className={css.section}>
          <h2 className={css.sectionTitle}>{title}</h2>
          {THEME_TOKENS.filter((definition) => definition.group === group).map(
            (definition) => (
              <div key={definition.key} className={styles.field}>
                <TokenControl
                  definition={definition}
                  value={tokens[definition.key]}
                  disabled={disabled}
                  onChange={(value) => onChange({ ...tokens, [definition.key]: value })}
                />
                {warnings
                  .filter((warning) => warning.tokenKey === definition.key)
                  .map((warning) => (
                    <div key={warning.message} className={css.warning} role="status">
                      {warning.message}
                    </div>
                  ))}
              </div>
            ),
          )}
        </section>
      ))}
    </div>
  );
}

function TokenControl({
  definition,
  value,
  disabled,
  onChange,
}: {
  definition: ThemeTokenDefinition;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  if (definition.kind === 'color')
    return (
      <ColorControl
        definition={definition}
        value={value}
        disabled={disabled}
        onChange={onChange}
      />
    );
  if (definition.kind === 'choice') {
    const isFont = definition.key === 'font.heading' || definition.key === 'font.body';
    // cada fonte aparece escrita nela mesma
    const options = definition.options.map((option) => ({
      ...option,
      style: isFont
        ? {
            fontFamily: themeVariables({ ...DEFAULT_THEME, 'font.body': option.value })[
              '--cms-font-body'
            ],
          }
        : undefined,
    }));
    return isFont ? (
      <SelectField
        label={definition.label}
        value={value}
        onChange={onChange}
        options={options}
        description={definition.help}
        isDisabled={disabled}
      />
    ) : (
      <OptionField
        label={definition.label}
        value={value}
        onChange={onChange}
        options={options}
        description={definition.help}
        isDisabled={disabled}
      />
    );
  }
  return (
    <RangeField
      label={definition.label}
      unit={definition.unit}
      description={definition.help}
      minimum={definition.minimum}
      maximum={definition.maximum}
      step={definition.step}
      value={Number(value)}
      isDisabled={disabled}
      onChange={(next) => onChange(String(next))}
    />
  );
}

/**
 * Seletor de cor e código lado a lado. O texto digitado só vale quando vira uma cor
 * completa.
 */
function ColorControl({
  definition,
  value,
  disabled,
  onChange,
}: {
  definition: ThemeTokenDefinition;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const type = (typed: string) => {
    setText(typed);
    const color = `#${typed.trim().replace(/^#/, '')}`.toLowerCase();
    if (!themeTokenError(definition, color)) onChange(color);
  };
  const incomplete = text.trim().replace(/^#/, '').toLowerCase() !== value.slice(1);
  return (
    <div className={styles.field}>
      <div className={css.colorRow} style={{ alignItems: 'end' }}>
        <input
          type="color"
          className={css.colorPicker}
          aria-label={`Escolher cor: ${definition.label}`}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
        />
        <Field
          label={definition.label}
          value={text}
          onChange={type}
          isDisabled={disabled}
        />
      </div>
      {incomplete ? (
        <span className={styles.help} role="status">
          Use uma cor no formato #1a2b3c.
        </span>
      ) : (
        definition.help && <span className={styles.help}>{definition.help}</span>
      )}
    </div>
  );
}
