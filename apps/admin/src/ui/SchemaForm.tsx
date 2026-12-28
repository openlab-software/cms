import type { JsonSchema } from '@/lib/api';
import { Field, styles } from './components';
import {
  DurationField,
  MoreOptions,
  OptionField,
  RangeField,
  StepperField,
  TagsField,
  ToggleField,
} from './fields';
import { FragmentField, ImageField, LinkField, LinksField, PathField } from './pickers';

/**
 * Nomes em português dos valores usados nos schemas do core e dos plugins; valor fora da
 * lista aparece como veio.
 */
const OPTION: Record<string, string> = {
  NONE: 'Nenhum',
  SM: 'Pequeno',
  MD: 'Médio',
  LG: 'Grande',
  SURFACE: 'Superfície',
  PRIMARY: 'Principal',
  SECONDARY: 'Secundário',
  FULL: 'Largura total',
  CONTAINED: 'Contida',
  AUTO: 'Automática',
  SPACE_BETWEEN: 'Nas pontas',
  START: 'Início',
  CENTER: 'Centro',
  END: 'Fim',
  CARDS: 'Cartões',
  LIST: 'Lista',
  SAME_TAB: 'Mesma aba',
  NEW_TAB: 'Nova aba',
  ALL: 'Tudo',
  NOTICES: 'Avisos',
  PAGES: 'Páginas',
};

/**
 * Formulário gerado a partir do JSON Schema (props de blocos, configurações de plugins).
 * O tipo do valor escolhe o campo;
 * `x-ui.widget` pede um específico: segmented, slider, number, link, links, image,
 * fragment, path ou duration (lista no README).
 */
export function SchemaForm({
  schema,
  value,
  onChange,
  skip = [],
}: {
  schema: JsonSchema;
  value: Record<string, unknown>;
  onChange: (value: Record<string, unknown>) => void;
  skip?: string[];
}) {
  const props = Object.entries(schema.properties ?? {})
    .filter(([key]) => !skip.includes(key) && !key.startsWith('__'))
    .sort(
      ([, left], [, right]) => (left['x-ui']?.order ?? 0) - (right['x-ui']?.order ?? 0),
    );
  const isShown = ([, property]: [string, JsonSchema]) => {
    const other = property['x-ui']?.showWhen;
    return !other || !!(value[other] ?? schema.properties?.[other]?.default);
  };
  if (props.length === 0)
    return <span className={styles.help}>Sem opções de configuração.</span>;
  const field = ([key, property]: [string, JsonSchema]) => (
    <SchemaField
      key={key}
      property={property}
      label={property['x-ui']?.label ?? property.title ?? key}
      isRequired={schema.required?.includes(key)}
      current={value[key] ?? property.default}
      onChange={(next) => onChange({ ...value, [key]: next })}
    />
  );
  const visible = props.filter(isShown);
  const advanced = visible.filter(([, property]) => property['x-ui']?.advanced);
  return (
    <div className={styles.grid}>
      {visible.filter(([, property]) => !property['x-ui']?.advanced).map(field)}
      {advanced.length > 0 && <MoreOptions>{advanced.map(field)}</MoreOptions>}
    </div>
  );
}

function SchemaField({
  property,
  label,
  isRequired,
  current,
  onChange,
}: {
  property: JsonSchema;
  label: string;
  isRequired?: boolean;
  current: unknown;
  onChange: (value: unknown) => void;
}) {
  const { widget, labels, help } = property['x-ui'] ?? {};
  const text = current == null ? '' : String(current);
  const isNumber = property.type === 'integer' || property.type === 'number';
  const { minimum, maximum } = property;
  if (
    property.enum ||
    (isNumber && widget === 'segmented' && minimum != null && maximum != null)
  ) {
    const values =
      property.enum ??
      Array.from({ length: maximum! - minimum! + 1 }, (_item, i) => minimum! + i);
    const options = values.map((option) => ({
      value: String(option),
      label: labels?.[String(option)] ?? OPTION[String(option)] ?? String(option),
    }));
    return (
      <OptionField
        label={label}
        description={help}
        value={text}
        onChange={(next) => onChange(isNumber ? Number(next) : next)}
        options={
          isRequired || property.default !== undefined
            ? options
            : [{ value: '', label: 'Nenhum' }, ...options]
        }
      />
    );
  }
  if (property.type === 'boolean')
    return (
      <ToggleField
        label={label}
        description={help}
        value={current === true}
        onChange={onChange}
      />
    );
  if (isNumber) {
    const number = current == null ? null : Number(current);
    if (widget === 'duration')
      return (
        <DurationField
          label={label}
          description={help}
          value={number ?? 0}
          onChange={onChange}
        />
      );
    if (
      widget !== 'number' &&
      minimum != null &&
      maximum != null &&
      maximum - minimum <= 20
    )
      return (
        <RangeField
          label={label}
          description={help}
          minimum={minimum}
          maximum={maximum}
          value={number ?? minimum}
          onChange={onChange}
        />
      );
    return (
      <StepperField
        label={label}
        minimum={minimum}
        maximum={maximum}
        value={number}
        onChange={(next) => onChange(next ?? undefined)}
        description={
          help ??
          (minimum != null && maximum != null ? `De ${minimum} a ${maximum}` : undefined)
        }
      />
    );
  }
  if (property.type === 'array')
    return (
      <TagsField
        label={label}
        description={help}
        value={Array.isArray(current) ? current.map(String) : []}
        onChange={onChange}
      />
    );
  if (widget === 'link')
    return (
      <LinkField
        label={label}
        description={help}
        value={text}
        onChange={(next) => onChange(next)}
      />
    );
  if (widget === 'links')
    return <LinksField label={label} value={text} onChange={onChange} />;
  if (widget === 'image')
    return <ImageField label={label} value={text} onChange={onChange} />;
  if (widget === 'fragment')
    return <FragmentField label={label} value={text} onChange={onChange} />;
  if (widget === 'path')
    return (
      <PathField label={label} description={help} value={text} onChange={onChange} />
    );
  return (
    <Field
      label={label}
      value={text}
      isRequired={isRequired}
      multiline={property.format === 'textarea'}
      type={property.format === 'uri' ? 'url' : undefined}
      description={help}
      placeholder={
        property.examples?.[0] != null ? String(property.examples[0]) : undefined
      }
      onChange={onChange}
    />
  );
}
