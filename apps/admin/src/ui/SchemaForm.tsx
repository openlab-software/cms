import { ICONS } from '@cms/blocks/icons';
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { JsonSchema } from '@/lib/api';
import { Button, Field, IconButton, styles } from './components';
import {
  DurationField,
  Labelled,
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
 * fragment, path, icon, long-text ou duration (lista no README). Lista de objetos vira
 * uma lista de itens, cada um com o próprio formulário.
 */
export function SchemaForm({
  schema,
  value,
  onChange,
  skip = [],
  only,
}: {
  schema: JsonSchema;
  value: Record<string, unknown>;
  onChange: (value: Record<string, unknown>) => void;
  skip?: string[];
  /** Só estes campos, nesta ordem. */
  only?: string[];
}) {
  const props = Object.entries(schema.properties ?? {})
    .filter(
      ([key]) =>
        !skip.includes(key) && !key.startsWith('__') && (!only || only.includes(key)),
    )
    .sort(([leftKey, left], [rightKey, right]) =>
      only
        ? only.indexOf(leftKey) - only.indexOf(rightKey)
        : (left['x-ui']?.order ?? 0) - (right['x-ui']?.order ?? 0),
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

type FieldProps = {
  property: JsonSchema;
  label: string;
  isRequired?: boolean;
  current: unknown;
  onChange: (value: unknown) => void;
};

/** O campo e, abaixo dele, os valores comuns a um clique (x-ui.suggestions). */
function SchemaField(props: FieldProps) {
  const { property, label, current, onChange } = props;
  const suggestions = property['x-ui']?.suggestions ?? [];
  if (suggestions.length === 0) return <SchemaInput {...props} />;
  const chosen = Array.isArray(current) ? current : null;
  const isList = property.type === 'array';
  // na lista, o que já foi escolhido aparece no próprio campo
  const offered = isList
    ? suggestions.filter((option) => !chosen?.includes(option))
    : suggestions;
  const choose = (option: string | number) =>
    onChange(isList ? [...(chosen ?? []), option] : option);
  return (
    <div className={styles.field}>
      <SchemaInput {...props} />
      <div className={styles.suggestions} role="group" aria-label={`Comuns: ${label}`}>
        {offered.map((option) => (
          <button
            key={option}
            type="button"
            className={styles.suggestion}
            aria-pressed={isList ? undefined : current === option}
            onClick={() => choose(option)}
          >
            {option}
          </button>
        ))}
      </div>
    </div>
  );
}

function SchemaInput({ property, label, isRequired, current, onChange }: FieldProps) {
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
  if (property.type === 'array' && property.items?.properties)
    return (
      <ItemsField
        label={label}
        itemLabel={property['x-ui']?.itemLabel ?? 'item'}
        schema={property.items}
        value={Array.isArray(current) ? (current as Item[]) : []}
        onChange={onChange}
      />
    );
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
  if (widget === 'icon')
    return <IconField label={label} value={text} onChange={onChange} />;
  if (property.format === 'date-time')
    return (
      <Field
        label={label}
        type="datetime-local"
        value={localTime(text)}
        description={help}
        onChange={(next) => onChange(next ? new Date(next).toISOString() : '')}
      />
    );
  if (widget === 'long-text')
    return (
      <div style={{ gridColumn: '1 / -1' }}>
        <Field
          label={label}
          description={help}
          isRequired={isRequired}
          multiline
          rows={16}
          value={text}
          onChange={onChange}
        />
      </div>
    );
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

/** Data guardada com fuso → valor do campo do navegador, no horário de quem edita. */
function localTime(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}

type Item = Record<string, unknown>;

/** O primeiro texto preenchido do item; imagens, links e opções não o identificam. */
function nameOf(item: Item, schema: JsonSchema) {
  const [key] =
    Object.entries(schema.properties ?? {})
      .filter(
        ([name, property]) =>
          property.type === 'string' &&
          !property.enum &&
          !property['x-ui']?.widget &&
          String(item[name] ?? '').trim(),
      )
      .sort(
        ([, left], [, right]) => (left['x-ui']?.order ?? 0) - (right['x-ui']?.order ?? 0),
      )[0] ?? [];
  return key ? String(item[key]) : '';
}

/** Lista de itens com os mesmos campos: perguntas, planos, imagens de uma galeria. */
function ItemsField({
  label,
  itemLabel,
  schema,
  value,
  onChange,
}: {
  label: string;
  itemLabel: string;
  schema: JsonSchema;
  value: Item[];
  onChange: (value: Item[]) => void;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const move = (index: number, by: -1 | 1) => {
    const next = [...value];
    const [item] = next.splice(index, 1);
    next.splice(index + by, 0, item);
    onChange(next);
    setOpen(null);
  };
  const add = () => {
    const blank = Object.entries(schema.properties ?? {}).map(([key, property]) => [
      key,
      property.default ?? (property.type === 'string' ? '' : undefined),
    ]);
    onChange([...value, Object.fromEntries(blank)]);
    setOpen(value.length);
  };
  return (
    <Labelled label={label}>
      {() => (
        <>
          {value.length > 0 && (
            <ul className={styles.linkList}>
              {value.map((item, i) => {
                const name = nameOf(item, schema) || `${itemLabel} ${i + 1}`;
                const isOpen = open === i;
                const toggle = () => setOpen(isOpen ? null : i);
                return (
                  <li key={i} className={styles.linkItem}>
                    <div className={styles.linkHead}>
                      <button
                        type="button"
                        className={styles.linkOpen}
                        aria-expanded={isOpen}
                        onClick={toggle}
                      >
                        <span>{name}</span>
                      </button>
                      <IconButton
                        icon={ArrowUp}
                        label={`Subir ${name}`}
                        isDisabled={i === 0}
                        onPress={() => move(i, -1)}
                      />
                      <IconButton
                        icon={ArrowDown}
                        label={`Descer ${name}`}
                        isDisabled={i === value.length - 1}
                        onPress={() => move(i, 1)}
                      />
                      <IconButton
                        icon={isOpen ? ChevronUp : ChevronDown}
                        label={isOpen ? `Fechar ${name}` : `Editar ${name}`}
                        onPress={toggle}
                      />
                    </div>
                    {isOpen && (
                      <div className={styles.linkBody}>
                        <SchemaForm
                          schema={schema}
                          value={item}
                          onChange={(next) =>
                            onChange(value.map((other, j) => (j === i ? next : other)))
                          }
                        />
                        <div>
                          <Button
                            variant="ghost"
                            onPress={() => {
                              onChange(value.filter((_item, j) => j !== i));
                              setOpen(null);
                            }}
                          >
                            <Trash2 aria-hidden />
                            Remover {itemLabel}
                          </Button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <div>
            <Button onPress={add}>
              <Plus aria-hidden />
              Adicionar {itemLabel}
            </Button>
          </div>
        </>
      )}
    </Labelled>
  );
}

function IconField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Labelled label={label}>
      {() => (
        <div className={styles.iconGrid}>
          {Object.entries(ICONS).map(([code, { label: name, icon: Icon }]) => (
            <button
              key={code}
              type="button"
              className={styles.choice}
              aria-label={name}
              title={name}
              aria-pressed={value === code}
              // clicar no escolhido tira o ícone
              onClick={() => onChange(value === code ? '' : code)}
            >
              <Icon size={18} aria-hidden />
            </button>
          ))}
        </div>
      )}
    </Labelled>
  );
}
