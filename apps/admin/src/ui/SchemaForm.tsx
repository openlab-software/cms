import type { JsonSchema } from '../lib/api';
import { Check, Field, SelectField, s } from './components';

/** Nomes em português dos valores usados nos schemas do core e dos plugins; valor fora da lista aparece como veio. */
const OPTION: Record<string, string> = {
  NONE: 'Nenhum', SM: 'Pequeno', MD: 'Médio', LG: 'Grande', SURFACE: 'Superfície', PRIMARY: 'Principal', SECONDARY: 'Secundário',
  FULL: 'Largura total', CONTAINED: 'Contida', AUTO: 'Automática', SPACE_BETWEEN: 'Nas pontas', START: 'Início', CENTER: 'Centro', END: 'Fim',
  CARDS: 'Cartões', LIST: 'Lista', SAME_TAB: 'Mesma aba', NEW_TAB: 'Nova aba', ALL: 'Tudo', NOTICES: 'Avisos', PAGES: 'Páginas',
};

/** Formulário gerado a partir do JSON Schema (props de blocos, configurações de plugins). */
export function SchemaForm({ schema, value, onChange, skip = [] }: {
  schema: JsonSchema; value: Record<string, unknown>; onChange: (v: Record<string, unknown>) => void; skip?: string[];
}) {
  const props = Object.entries(schema.properties ?? {}).filter(([k]) => !skip.includes(k) && !k.startsWith('__'));
  if (props.length === 0) return <span className={s.help}>Sem opções de configuração.</span>;
  const set = (k: string, v: unknown) => onChange({ ...value, [k]: v });
  return (
    <div className={s.grid}>
      {props.map(([key, p]) => {
        const label = p['x-ui']?.label ?? p.title ?? key;
        const required = schema.required?.includes(key);
        const current = value[key] ?? p.default;
        if (p.enum) {
          return <SelectField key={key} label={label} value={String(current ?? '')} onChange={(v) => set(key, p.type === 'integer' ? Number(v) : v)}
            options={[...(required ? [] : [{ value: '', label: '—' }]), ...p.enum.map((e) => ({ value: String(e), label: OPTION[String(e)] ?? String(e) }))]} />;
        }
        if (p.type === 'boolean') return <Check key={key} isSelected={current === true} onChange={(v) => set(key, v)}>{label}</Check>;
        if (p.type === 'integer' || p.type === 'number') {
          return <Field key={key} label={label} type="number" value={current == null ? '' : String(current)} isRequired={required}
            description={p.minimum != null || p.maximum != null ? `Entre ${p.minimum ?? '…'} e ${p.maximum ?? '…'}` : undefined}
            onChange={(v) => set(key, v === '' ? undefined : Number(v))} />;
        }
        if (p.type === 'array') {
          return <Field key={key} label={`${label} (separados por vírgula)`} value={Array.isArray(current) ? current.join(', ') : ''}
            onChange={(v) => set(key, v.split(',').map((x) => x.trim()).filter(Boolean))} />;
        }
        return <Field key={key} label={label} value={current == null ? '' : String(current)} isRequired={required} multiline={p.format === 'textarea'}
          placeholder={p.examples?.[0] != null ? String(p.examples[0]) : undefined} onChange={(v) => set(key, v)} />;
      })}
    </div>
  );
}
