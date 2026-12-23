import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
  Badge as OLBadge, Button as OLButton, buttonStyles, Checkbox, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
  Table as OLTable, TableBody, TableCell, TableHead, TableHeader, TableRow, Textarea,
} from '@openlab-ui/react';
import { useId, type ComponentProps, type ReactNode } from 'react';
import { create } from 'zustand';
import { ApiError } from '../lib/api';
import * as css from './ui.css';

/* Camada fina sobre o @openlab-ui/react: as telas usam estes nomes, o visual vem da biblioteca. */

const VARIANT = { primary: 'default', secondary: 'outline', danger: 'destructive', ghost: 'ghost' } as const;
type Variant = keyof typeof VARIANT;
const sizeOf = (v: Variant) => (v === 'ghost' ? 'sm' : 'default');

/** Classes; `btn` serve para links com aparência de botão. */
const s = {
  ...css,
  btn: Object.fromEntries((Object.keys(VARIANT) as Variant[]).map((v) => [v, [buttonStyles.button({ variant: VARIANT[v], size: sizeOf(v) }), css.btnLink, ...(v === 'ghost' ? [css.btnLinkGhost] : [])].join(' ')])) as Record<Variant, string>,
};

export function Button({ variant = 'secondary', onPress, isDisabled, type = 'button', ...p }: {
  variant?: Variant; onPress?: () => void; isDisabled?: boolean; type?: 'button' | 'submit'; children: ReactNode; 'aria-label'?: string;
}) {
  return <OLButton {...p} type={type} variant={VARIANT[variant]} size={sizeOf(variant)} data-variant={variant} disabled={isDisabled} onClick={onPress ? () => onPress() : undefined} />;
}

export function Field(p: {
  label: string; value: string; onChange: (v: string) => void; description?: string; multiline?: boolean;
  type?: string; isRequired?: boolean; placeholder?: string; isDisabled?: boolean;
}) {
  const id = useId();
  const common = {
    id, value: p.value, required: p.isRequired, disabled: p.isDisabled, placeholder: p.placeholder, 'aria-describedby': p.description ? `${id}-d` : undefined,
  };
  return (
    <div className={s.field}>
      <label className={s.label} htmlFor={id}>{p.label}{p.isRequired ? ' *' : ''}</label>
      {p.multiline
        ? <Textarea {...common} rows={4} style={{ resize: 'vertical' }} onChange={(e) => p.onChange(e.target.value)} />
        : <Input {...common} type={p.type} onChange={(e) => p.onChange(e.target.value)} />}
      {p.description && <span id={`${id}-d`} className={s.help}>{p.description}</span>}
    </div>
  );
}

export function SelectField(p: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; description?: string }) {
  const id = useId();
  return (
    <div className={s.field}>
      <span className={s.label} id={`${id}-l`}>{p.label}</span>
      <Select items={p.options} value={p.value} onValueChange={(v) => p.onChange(String(v ?? ''))}>
        <SelectTrigger aria-labelledby={`${id}-l`} aria-describedby={p.description ? `${id}-d` : undefined} style={{ width: '100%', fontFamily: 'inherit', color: 'inherit' }}><SelectValue /></SelectTrigger>
        <SelectContent alignItemWithTrigger={false} render={<div className={css.selectPopup} />}>
          {p.options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
        </SelectContent>
      </Select>
      {p.description && <span id={`${id}-d`} className={s.help}>{p.description}</span>}
    </div>
  );
}

export function Check(p: { children: ReactNode; isSelected: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className={s.checkbox}>
      <Checkbox checked={p.isSelected} onCheckedChange={(v) => p.onChange(v)} />
      <span>{p.children}</span>
    </label>
  );
}

const TONE = { neutral: 'secondary', ok: 'default', warn: 'outline', danger: 'destructive' } as const;
type Tone = keyof typeof TONE;
export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <OLBadge variant={TONE[tone]}>{children}</OLBadge>;
}

export const Table = (p: ComponentProps<'table'>) => <div className={s.tableBox}><OLTable {...p} /></div>;
/** Célula que quebra linha: títulos, URLs e resumos do CMS são longos. */
export const Td = (p: ComponentProps<'td'>) => <TableCell {...p} style={{ whiteSpace: 'normal', overflowWrap: 'anywhere', minWidth: '6rem', ...p.style }} />;
export { TableBody, TableHead as Th, TableHeader, TableRow as Tr };

export function ErrorBox({ error }: { error: unknown }) {
  if (!error) return null;
  const msg = error instanceof ApiError ? `${error.title}: ${error.message}` : (error as Error).message;
  return <div role="alert" className={s.alert.error}>{msg}</div>;
}

export function PageHead({ title, children }: { title: string; children?: ReactNode }) {
  return <div className={s.pageHead}><h1>{title}</h1><div className={s.row}>{children}</div></div>;
}

export const statusTone = (st?: string): Tone =>
  st === 'PUBLISHED' || st === 'ACTIVE' || st === 'HEALTHY' || st === 'READY' ? 'ok'
    : st === 'DRAFT' || st === 'INSTALLING' || st === 'DEGRADED' || st === 'PENDING' ? 'warn'
      : st === 'FAILED' || st === 'DOWN' ? 'danger' : 'neutral';

/* ------------------------------------------------------------------ confirmação */

interface Question { title: string; detail?: string; action: string; danger: boolean; run: () => void }
const useQuestion = create<{ q: Question | null; open: boolean }>(() => ({ q: null, open: false }));

/** Pede confirmação antes de executar `run` (o diálogo é o <ConfirmHost/>, montado uma vez no Shell). */
export const ask = (title: string, run: () => void, o: { action?: string; detail?: string; danger?: boolean } = {}) =>
  useQuestion.setState({ open: true, q: { title, run, detail: o.detail, action: o.action ?? 'Excluir', danger: o.danger ?? true } });

export function ConfirmHost() {
  const { q, open } = useQuestion();
  const close = () => useQuestion.setState({ open: false });
  return (
    <AlertDialog open={open} onOpenChange={(v) => { if (!v) close(); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{q?.title}</AlertDialogTitle>
          {q?.detail && <AlertDialogDescription>{q.detail}</AlertDialogDescription>}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction variant={q?.danger ? 'destructive' : 'default'} onClick={() => { close(); q?.run(); }}>{q?.action}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export { s };
