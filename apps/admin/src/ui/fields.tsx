import { Combobox } from '@base-ui/react/combobox';
import {
  Button as OLButton,
  Input,
  Switch,
  ToggleGroup,
  ToggleGroupItem,
} from '@openlab-ui/react';
import { Check as CheckIcon, ChevronsUpDown, Minus, Plus, Search, X } from 'lucide-react';
import { useId, useState, type CSSProperties, type ReactNode } from 'react';
import { plain } from '@/lib/text';
import { SelectField } from './components';
import * as css from './ui.css';

/*
 * Campos que evitam digitação: cada um serve a um tipo de escolha. Texto livre continua
 * em
 * <Field/>.
 */

interface Described {
  label: string;
  description?: ReactNode;
  isDisabled?: boolean;
}
export interface Option {
  value: string;
  label: string;
  hint?: string;
  style?: CSSProperties;
}

/**
 * Rótulo, controle e ajuda, com os ids ligados para leitores de tela. `render` recebe os
 * ids.
 */
export function Labelled({
  label,
  description,
  trailing,
  children,
}: {
  label: string;
  description?: ReactNode;
  trailing?: ReactNode;
  children: (ids: { labelId: string; describedBy?: string }) => ReactNode;
}) {
  const id = useId();
  return (
    <div className={css.field} role="group" aria-labelledby={`${id}-l`}>
      <span className={css.labelRow}>
        <span className={css.label} id={`${id}-l`}>
          {label}
        </span>
        {trailing}
      </span>
      {children({ labelId: `${id}-l`, describedBy: description ? `${id}-d` : undefined })}
      {description && (
        <span id={`${id}-d`} className={css.help}>
          {description}
        </span>
      )}
    </div>
  );
}

/** Escolha única com as opções à vista, em botões. Para até seis opções curtas. */
export function ChoiceField({
  label,
  value,
  onChange,
  options,
  columns,
  description,
  isDisabled,
}: Described & {
  value: string;
  onChange: (value: string) => void;
  options: Option[];
  columns?: number;
}) {
  return (
    <Labelled label={label} description={description}>
      {({ labelId, describedBy }) => (
        <ToggleGroup
          aria-labelledby={labelId}
          aria-describedby={describedBy}
          disabled={isDisabled}
          value={[value]}
          onValueChange={(next) => {
            if (next[0] !== undefined) onChange(String(next[0]));
          }}
          render={
            <div
              className={css.choices}
              style={
                columns
                  ? { display: 'grid', gridTemplateColumns: `repeat(${columns}, 1fr)` }
                  : undefined
              }
            />
          }
        >
          {options.map((option) => (
            <ToggleGroupItem
              key={option.value}
              value={option.value}
              title={option.hint}
              render={
                <button type="button" className={css.choice} style={option.style} />
              }
            >
              {option.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      )}
    </Labelled>
  );
}

/** Opções curtas viram botões; listas longas, um seletor. */
export function OptionField(
  props: Described & {
    value: string;
    onChange: (value: string) => void;
    options: Option[];
  },
) {
  const isShort =
    props.options.length <= 6 &&
    props.options.reduce((total, option) => total + option.label.length + 2, 0) <= 34;
  if (isShort) return <ChoiceField {...props} />;
  return (
    <SelectField
      label={props.label}
      value={props.value}
      onChange={props.onChange}
      options={props.options}
      description={props.description}
      isDisabled={props.isDisabled}
    />
  );
}

/** Liga e desliga. Vale na hora; para aceitar termos num formulário, use <Check/>. */
export function ToggleField({
  label,
  value,
  onChange,
  description,
  isDisabled,
}: Described & { value: boolean; onChange: (value: boolean) => void }) {
  const id = useId();
  return (
    <div className={css.field}>
      <label className={css.toggle}>
        <span>{label}</span>
        <Switch
          checked={value}
          disabled={isDisabled}
          aria-describedby={description ? id : undefined}
          onCheckedChange={(checked) => onChange(checked)}
        />
      </label>
      {description && (
        <span id={id} className={css.help}>
          {description}
        </span>
      )}
    </div>
  );
}

/** Número com botões de menos e mais; digitar também funciona. Vazio devolve `null`. */
export function StepperField({
  label,
  value,
  onChange,
  minimum = 0,
  maximum = Infinity,
  step = 1,
  unit,
  description,
  placeholder,
  isDisabled,
}: Described & {
  value: number | null;
  onChange: (value: number | null) => void;
  minimum?: number;
  maximum?: number;
  step?: number;
  unit?: string;
  placeholder?: string;
}) {
  const clamp = (next: number) => Math.max(minimum, Math.min(maximum, next));
  return (
    <Labelled label={label} description={description}>
      {({ labelId, describedBy }) => (
        <div className={css.stepper}>
          <OLButton
            variant="outline"
            size="icon"
            aria-label={`Diminuir: ${label}`}
            disabled={isDisabled || value === null || value <= minimum}
            onClick={() => onChange(clamp((value ?? minimum) - step))}
          >
            <Minus aria-hidden />
          </OLButton>
          <Input
            type="number"
            inputMode="numeric"
            aria-labelledby={labelId}
            aria-describedby={describedBy}
            min={minimum}
            max={Number.isFinite(maximum) ? maximum : undefined}
            step="any"
            placeholder={placeholder}
            disabled={isDisabled}
            value={value ?? ''}
            onChange={(event) =>
              onChange(event.target.value === '' ? null : Number(event.target.value))
            }
            onBlur={() => {
              if (value !== null && value !== clamp(value)) onChange(clamp(value));
            }}
          />
          {unit && <span className={css.stepperUnit}>{unit}</span>}
          <OLButton
            variant="outline"
            size="icon"
            aria-label={`Aumentar: ${label}`}
            disabled={isDisabled || (value ?? -Infinity) >= maximum}
            onClick={() =>
              onChange(value === null ? clamp(minimum) : clamp(value + step))
            }
          >
            <Plus aria-hidden />
          </OLButton>
        </div>
      )}
    </Labelled>
  );
}

/** Número dentro de uma faixa pequena, arrastando. O valor fica sempre à vista. */
export function RangeField({
  label,
  value,
  onChange,
  minimum,
  maximum,
  step = 1,
  unit = '',
  description,
  isDisabled,
}: Described & {
  value: number;
  onChange: (value: number) => void;
  minimum: number;
  maximum: number;
  step?: number;
  unit?: string;
}) {
  const id = useId();
  const shown = `${value}${unit && ` ${unit}`}`;
  return (
    <div className={css.field}>
      <label className={css.labelRow} htmlFor={id}>
        <span className={css.label}>{label}</span>
        <output className={css.value}>{shown}</output>
      </label>
      <input
        id={id}
        type="range"
        className={css.slider}
        min={minimum}
        max={maximum}
        step={step}
        value={value}
        disabled={isDisabled}
        aria-valuetext={shown}
        aria-describedby={description ? `${id}-d` : undefined}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      {description && (
        <span id={`${id}-d`} className={css.help}>
          {description}
        </span>
      )}
    </div>
  );
}

const CUSTOM = '\u0000'; // marca a opção "usar o que digitei"

/**
 * Lista com busca, para escolher algo que existe pelo nome. Com `customLabel`, também
 * aceita o que foi digitado.
 */
export function PickerField({
  label,
  value,
  onChange,
  options,
  placeholder = 'Escolher',
  emptyText = 'Nada encontrado.',
  description,
  customLabel,
  isLoading,
  isDisabled,
}: Described & {
  value: string;
  onChange: (value: string) => void;
  options: Option[];
  placeholder?: string;
  emptyText?: string;
  customLabel?: (typed: string) => string;
  isLoading?: boolean;
}) {
  const [query, setQuery] = useState('');
  const typed = query.trim();
  const isNew =
    !!customLabel &&
    !!typed &&
    !options.some(
      (option) => option.value === typed || plain(option.label) === plain(typed),
    );
  const items = isNew
    ? [...options, { value: CUSTOM, label: customLabel(typed) }]
    : options;
  const selected =
    options.find((option) => option.value === value) ??
    (value ? { value, label: value } : null);
  return (
    <Labelled label={label} description={description}>
      {({ labelId, describedBy }) => (
        <Combobox.Root
          items={items}
          value={selected}
          disabled={isDisabled}
          inputValue={query}
          onInputValueChange={setQuery}
          autoHighlight
          isItemEqualToValue={(item: Option, current: Option) =>
            item.value === current.value
          }
          itemToStringLabel={(item: Option) => item.label}
          filter={(item: Option, search) =>
            item.value === CUSTOM ||
            plain(`${item.label} ${item.hint ?? ''}`).includes(plain(search.trim()))
          }
          onOpenChange={(open) => {
            if (open) setQuery('');
          }}
          onValueChange={(item: Option | null) => {
            if (item) onChange(item.value === CUSTOM ? typed : item.value);
          }}
        >
          <Combobox.Trigger
            className={css.pickerTrigger}
            aria-labelledby={labelId}
            aria-describedby={describedBy}
            data-empty={!selected || undefined}
          >
            <span className={css.pickerText}>
              {selected ? (
                <>
                  {selected.label}
                  {selected.hint && <small>{selected.hint}</small>}
                </>
              ) : isLoading ? (
                'Carregando…'
              ) : (
                placeholder
              )}
            </span>
            <ChevronsUpDown size={16} aria-hidden />
          </Combobox.Trigger>
          <Combobox.Portal>
            <Combobox.Positioner
              className={css.pickerPositioner}
              align="start"
              sideOffset={4}
            >
              <Combobox.Popup className={css.pickerPopup} aria-label={label}>
                <div className={css.pickerSearch}>
                  <Search size={16} aria-hidden />
                  <Combobox.Input
                    placeholder={customLabel ? 'Buscar ou digitar' : 'Buscar'}
                    aria-label={`Buscar em ${label}`}
                  />
                </div>
                <Combobox.Empty className={css.pickerEmpty}>
                  {isLoading ? 'Carregando…' : emptyText}
                </Combobox.Empty>
                <Combobox.List className={css.pickerList}>
                  {(item: Option) => (
                    <Combobox.Item
                      key={item.value}
                      value={item}
                      className={css.pickerItem}
                    >
                      <span className={css.pickerText} style={item.style}>
                        {item.label}
                        {item.hint && <small>{item.hint}</small>}
                      </span>
                      <Combobox.ItemIndicator>
                        <CheckIcon size={16} aria-hidden />
                      </Combobox.ItemIndicator>
                    </Combobox.Item>
                  )}
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>
      )}
    </Labelled>
  );
}

/**
 * Vários valores, como etiquetas. Escolhe das sugestões ou acrescenta o que for digitado.
 */
export function TagsField({
  label,
  value,
  onChange,
  options = [],
  placeholder,
  description,
  normalize = (typed) => typed,
  isDisabled,
}: Described & {
  value: string[];
  onChange: (value: string[]) => void;
  options?: Option[];
  placeholder?: string;
  normalize?: (typed: string) => string;
}) {
  const nameOf = (tag: string) =>
    options.find((option) => option.value === tag)?.label ?? tag;
  const add = (tag: string) => {
    const next = normalize(tag);
    if (next && !value.includes(next)) onChange([...value, next]);
  };
  return (
    <div className={css.field}>
      <PickerField
        label={label}
        value=""
        onChange={add}
        options={options.filter((option) => !value.includes(option.value))}
        placeholder={placeholder ?? 'Adicionar'}
        description={description}
        isDisabled={isDisabled}
        emptyText="Digite para acrescentar."
        customLabel={(typed) => `Adicionar “${normalize(typed)}”`}
      />
      {value.length > 0 && (
        <ul className={css.tags} aria-label={`${label}: escolhidos`}>
          {value.map((tag) => (
            <li key={tag} className={css.tag} title={tag}>
              <span>{nameOf(tag)}</span>
              <button
                type="button"
                aria-label={`Remover ${nameOf(tag)}`}
                disabled={isDisabled}
                onClick={() => onChange(value.filter((other) => other !== tag))}
              >
                <X size={14} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const DURATIONS: [number, string][] = [
  [0, 'Não guardar'],
  [60, '1 minuto'],
  [300, '5 minutos'],
  [900, '15 minutos'],
  [3600, '1 hora'],
  [21600, '6 horas'],
  [86400, '1 dia'],
];
/** Tempo em segundos, escolhido por nome. */
export function DurationField({
  label,
  value,
  onChange,
  description,
}: Described & { value: number; onChange: (value: number) => void }) {
  const known = DURATIONS.some(([seconds]) => seconds === value)
    ? DURATIONS
    : [...DURATIONS, [value, `${value} segundos`] as [number, string]];
  return (
    <SelectField
      label={label}
      value={String(value)}
      onChange={(next) => onChange(Number(next))}
      description={description}
      options={known.map(([seconds, text]) => ({ value: String(seconds), label: text }))}
    />
  );
}

/** Opções que quase ninguém muda ficam recolhidas. */
export const MoreOptions = ({
  label = 'Opções avançadas',
  isOpen,
  children,
}: {
  label?: string;
  isOpen?: boolean;
  children: ReactNode;
}) => (
  <details className={css.more} open={isOpen}>
    <summary>{label}</summary>
    <div className={css.moreBody}>{children}</div>
  </details>
);
