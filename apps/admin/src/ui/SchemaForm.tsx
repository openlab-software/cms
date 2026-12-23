import type { JsonSchema } from '@/lib/api';
import { Check, Field, SelectField, styles } from './components';

/** Nomes em português dos valores usados nos schemas do core e dos plugins; valor fora da lista aparece como veio. */
const OPTION: Record<string, string> = {
  NONE: 'Nenhum', SM: 'Pequeno', MD: 'Médio', LG: 'Grande', SURFACE: 'Superfície', PRIMARY: 'Principal', SECONDARY: 'Secundário',
  FULL: 'Largura total', CONTAINED: 'Contida', AUTO: 'Automática', SPACE_BETWEEN: 'Nas pontas', START: 'Início', CENTER: 'Centro', END: 'Fim',
  CARDS: 'Cartões', LIST: 'Lista', SAME_TAB: 'Mesma aba', NEW_TAB: 'Nova aba', ALL: 'Tudo', NOTICES: 'Avisos', PAGES: 'Páginas',
};

/** Formulário gerado a partir do JSON Schema (props de blocos, configurações de plugins). */
export function SchemaForm({ schema, value, onChange, skip = [] }: {
  schema: JsonSchema; value: Record<string, unknown>; onChange: (value: Record<string, unknown>) => void; skip?: string[];
}) {
  const props = Object.entries(schema.properties ?? {}).filter(([key]) => !skip.includes(key) && !key.startsWith('__'));
  if (props.length === 0) return <span className={styles.help}>Sem opções de configuração.</span>;
  const set = (key: string, fieldValue: unknown) => onChange({ ...value, [key]: fieldValue });
  return (
    <div className={styles.grid}>
      {props.map(([key, property]) => {
        const label = property['x-ui']?.label ?? property.title ?? key;
        const required = schema.required?.includes(key);
        const current = value[key] ?? property.default;
        if (property.enum) {
          return <SelectField key={key} label={label} value={String(current ?? '')} onChange={(value) => set(key, property.type === 'integer' ? Number(value) : value)}
            options={[...(required ? [] : [{ value: '', label: '—' }]), ...property.enum.map((option) => ({ value: String(option), label: OPTION[String(option)] ?? String(option) }))]} />;
        }
        if (property.type === 'boolean') return <Check key={key} isSelected={current === true} onChange={(value) => set(key, value)}>{label}</Check>;
        if (property.type === 'integer' || property.type === 'number') {
          return <Field key={key} label={label} type="number" value={current == null ? '' : String(current)} isRequired={required}
            description={property.minimum != null || property.maximum != null ? `Entre ${property.minimum ?? '…'} e ${property.maximum ?? '…'}` : undefined}
            onChange={(value) => set(key, value === '' ? undefined : Number(value))} />;
        }
        if (property.type === 'array') {
          return <Field key={key} label={`${label} (separados por vírgula)`} value={Array.isArray(current) ? current.join(', ') : ''}
            onChange={(value) => set(key, value.split(',').map((part) => part.trim()).filter(Boolean))} />;
        }
        return <Field key={key} label={label} value={current == null ? '' : String(current)} isRequired={required} multiline={property.format === 'textarea'}
          placeholder={property.examples?.[0] != null ? String(property.examples[0]) : undefined} onChange={(value) => set(key, value)} />;
      })}
    </div>
  );
}
