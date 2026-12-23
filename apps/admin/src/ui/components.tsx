import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
  Badge as OLBadge, Button as OLButton, buttonStyles, Checkbox, Dialog, DialogContent, DialogHeader, DialogTitle, Input, Menu, Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
  Table as OLTable, TableBody, TableCell, TableHead, TableHeader, TableRow, Tabs as OLTabs, TabsList, TabsTrigger,
  Textarea, ToggleGroup, ToggleGroupItem, Tooltip, TooltipContent, TooltipTrigger,
} from '@openlab-ui/react';
import type { LucideIcon } from 'lucide-react';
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

/** Botão só com ícone: o rótulo vira nome acessível e dica (com o atalho, se houver). `pressed` é para botões que ligam e desligam algo. */
export function IconButton({ icon: Icon, label, shortcut, variant = 'ghost', onPress, isDisabled, pressed }: {
  icon: LucideIcon; label: string; shortcut?: string; variant?: Variant; onPress: () => void; isDisabled?: boolean; pressed?: boolean;
}) {
  return (
    <Tooltip>
      <TooltipTrigger render={<OLButton variant={VARIANT[variant]} size="icon-sm" data-variant={variant} aria-label={label} aria-pressed={pressed} disabled={isDisabled} onClick={() => onPress()} />}>
        <Icon aria-hidden />
      </TooltipTrigger>
      <TooltipContent side="bottom">{label}{shortcut ? ` (${shortcut})` : ''}</TooltipContent>
    </Tooltip>
  );
}

/** Abas de painel. O conteúdo fica com quem usa: envolva-o em `role="tabpanel"` com o `id` recebido em `panelId`. */
export function Tabs<T extends string>({ label, value, onChange, items, panelId }: { label: string; value: T; onChange: (v: T) => void; items: readonly (readonly [T, string])[]; panelId: string }) {
  return (
    <OLTabs value={value} onValueChange={(v) => onChange(v as T)} render={<div className={css.tabs} />}>
      <TabsList variant="line" aria-label={label} render={<div className={css.tabList} />}>
        {items.map(([k, text]) => <TabsTrigger key={k} value={k} aria-controls={panelId} render={<button className={css.tab} />}>{text}</TabsTrigger>)}
      </TabsList>
    </OLTabs>
  );
}

/** Escolha única entre poucas opções, só com ícones. */
export function Segmented<T extends string>({ label, value, onChange, items }: { label: string; value: T; onChange: (v: T) => void; items: readonly { value: T; label: string; icon: LucideIcon }[] }) {
  return (
    <ToggleGroup aria-label={label} variant="outline" size="sm" value={[value]} onValueChange={(v) => { if (v[0]) onChange(v[0] as T); }}>
      {items.map(({ value: v, label: text, icon: Icon }) => (
        <ToggleGroupItem key={v} value={v} aria-label={text} title={text} render={<button className={css.segment} />}><Icon size={16} aria-hidden /></ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

export type MenuEntry = { label: string; onSelect?: () => void; href?: string; icon?: LucideIcon; danger?: boolean; checked?: boolean; isDisabled?: boolean } | 'separator';
/** Menu de ações; `trigger` é o conteúdo do botão que abre. */
export function ActionMenu({ label, trigger, items, iconOnly = true }: { label: string; trigger: ReactNode; items: MenuEntry[]; iconOnly?: boolean }) {
  return (
    <Menu.Root>
      <Menu.Trigger aria-label={label} title={label} render={<OLButton variant="ghost" size={iconOnly ? 'icon-sm' : 'sm'} data-variant="ghost" />}>{trigger}</Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={6} style={{ zIndex: 50 }}>
          {/* a biblioteca fixa o popup na tela; quem posiciona aqui é o Positioner */}
          <Menu.Popup style={{ position: 'static' }} render={<div className={css.menuPopup} />}>
            {items.map((it, i) => {
              if (it === 'separator') return <Menu.Separator key={i} />;
              const body = <>{it.icon && <it.icon size={16} aria-hidden />}<span>{it.label}</span></>;
              const look = <div className={css.menuItem} data-danger={it.danger || undefined} />;
              if (it.href) return <Menu.LinkItem key={i} href={it.href} target="_blank" rel="noreferrer" render={<a className={css.menuItem} />}>{body}</Menu.LinkItem>;
              if (it.checked !== undefined) return <Menu.CheckboxItem key={i} checked={it.checked} closeOnClick onClick={it.onSelect} render={look}>{body}</Menu.CheckboxItem>;
              return <Menu.Item key={i} disabled={it.isDisabled} onClick={it.onSelect} render={look}>{body}</Menu.Item>;
            })}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

/** Diálogo com formulário curto; quem usa controla quando fecha. */
export function FormDialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent showCloseButton={false}>
        <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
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
