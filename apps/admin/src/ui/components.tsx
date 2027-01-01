import { ContextMenu as BaseContextMenu } from '@base-ui/react/context-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Badge as OLBadge,
  Button as OLButton,
  buttonStyles,
  Checkbox,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  Input,
  Menu,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Table as OLTable,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs as OLTabs,
  TabsList,
  TabsTrigger,
  Textarea,
  ToggleGroup,
  ToggleGroupItem,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@openlab-ui/react';
import type { LucideIcon } from 'lucide-react';
import { useId, type ComponentProps, type CSSProperties, type ReactNode } from 'react';
import { create } from 'zustand';
import { ApiError } from '@/lib/api';
import { statusColors } from './theme.css';
import * as css from './ui.css';

/*
 * Camada fina sobre o @openlab-ui/react: as telas usam estes nomes, o visual vem da
 * biblioteca.
 */

const VARIANT = {
  primary: 'default',
  secondary: 'outline',
  danger: 'destructive',
  ghost: 'ghost',
} as const;
type Variant = keyof typeof VARIANT;
const sizeOf = (variant: Variant) => (variant === 'ghost' ? 'sm' : 'default');

/** Classes; `button` serve para links com aparência de botão. */
const styles = {
  ...css,
  button: Object.fromEntries(
    (Object.keys(VARIANT) as Variant[]).map((variant) => [
      variant,
      [
        buttonStyles.button({ variant: VARIANT[variant], size: sizeOf(variant) }),
        css.buttonLink,
        ...(variant === 'ghost'
          ? [css.buttonLinkGhost]
          : variant === 'secondary'
            ? [css.buttonLinkSecondary]
            : []),
      ].join(' '),
    ]),
  ) as Record<Variant, string>,
};

export function Button({
  variant = 'secondary',
  onPress,
  isDisabled,
  type = 'button',
  ...props
}: {
  variant?: Variant;
  onPress?: () => void;
  isDisabled?: boolean;
  type?: 'button' | 'submit';
  children: ReactNode;
  'aria-label'?: string;
}) {
  return (
    <OLButton
      {...props}
      type={type}
      variant={VARIANT[variant]}
      size={sizeOf(variant)}
      data-variant={variant}
      disabled={isDisabled}
      onClick={onPress ? () => onPress() : undefined}
    />
  );
}

/**
 * Botão só com ícone: o rótulo vira nome acessível e dica (com o atalho, se houver).
 * `pressed` é para botões que ligam e desligam algo.
 */
export function IconButton({
  icon: Icon,
  label,
  shortcut,
  variant = 'ghost',
  onPress,
  isDisabled,
  pressed,
}: {
  icon: LucideIcon;
  label: string;
  shortcut?: string;
  variant?: Variant;
  onPress: () => void;
  isDisabled?: boolean;
  pressed?: boolean;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <OLButton
            variant={VARIANT[variant]}
            size="icon-sm"
            data-variant={variant}
            aria-label={label}
            aria-pressed={pressed}
            disabled={isDisabled}
            onClick={() => onPress()}
          />
        }
      >
        <Icon aria-hidden />
      </TooltipTrigger>
      <TooltipContent side="bottom">
        {label}
        {shortcut ? ` (${shortcut})` : ''}
      </TooltipContent>
    </Tooltip>
  );
}

/**
 * Abas de painel. O conteúdo fica com quem usa: envolva-o em `role="tabpanel"` com o `id`
 * recebido em `panelId`.
 */
export function Tabs<T extends string>({
  label,
  value,
  onChange,
  items,
  panelId,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  items: readonly (readonly [T, string])[];
  panelId: string;
}) {
  return (
    <OLTabs
      value={value}
      onValueChange={(value) => onChange(value as T)}
      render={<div className={css.tabs} />}
    >
      <TabsList
        variant="line"
        aria-label={label}
        render={<div className={css.tabList} />}
      >
        {items.map(([key, text]) => (
          <TabsTrigger
            key={key}
            value={key}
            aria-controls={panelId}
            render={<button className={css.tab} />}
          >
            {text}
          </TabsTrigger>
        ))}
      </TabsList>
    </OLTabs>
  );
}

/** Escolha única entre poucas opções, só com ícones. */
export function Segmented<T extends string>({
  label,
  value,
  onChange,
  items,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  items: readonly { value: T; label: string; icon: LucideIcon }[];
}) {
  return (
    <ToggleGroup
      aria-label={label}
      variant="outline"
      size="sm"
      value={[value]}
      onValueChange={(value) => {
        if (value[0]) onChange(value[0] as T);
      }}
    >
      {items.map(({ value: itemValue, label: text, icon: Icon }) => (
        <ToggleGroupItem
          key={itemValue}
          value={itemValue}
          aria-label={text}
          title={text}
          render={<button className={css.segment} />}
        >
          <Icon size={16} aria-hidden />
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

export type MenuEntry =
  | {
      label: string;
      onSelect?: () => void;
      href?: string;
      icon?: LucideIcon;
      danger?: boolean;
      checked?: boolean;
      isDisabled?: boolean;
      /** Atalho do teclado, à direita. */
      shortcut?: string;
    }
  | 'separator';
/** A biblioteca traz a própria cópia do menu: cada menu usa as peças da sua. */
const MenuItems = ({
  items,
  parts: Parts = Menu,
}: {
  items: MenuEntry[];
  parts?: typeof Menu | typeof BaseContextMenu;
}) => (
  <>
    {items.map((item, i) => {
      if (item === 'separator')
        return <Parts.Separator key={i} className={css.menuSeparator} />;
      const body = (
        <>
          {item.icon && <item.icon size={16} aria-hidden />}
          <span>{item.label}</span>
          {item.shortcut && <kbd className={css.menuKeys}>{item.shortcut}</kbd>}
        </>
      );
      const look = (
        <div className={css.menuItem} data-danger={item.danger || undefined} />
      );
      if (item.href)
        return (
          <Parts.LinkItem
            key={i}
            href={item.href}
            target="_blank"
            rel="noreferrer"
            render={<a className={css.menuItem} />}
          >
            {body}
          </Parts.LinkItem>
        );
      if (item.checked !== undefined)
        return (
          <Parts.CheckboxItem
            key={i}
            checked={item.checked}
            closeOnClick
            onClick={item.onSelect}
            render={look}
          >
            {body}
          </Parts.CheckboxItem>
        );
      return (
        <Parts.Item
          key={i}
          disabled={item.isDisabled}
          onClick={item.onSelect}
          render={look}
        >
          {body}
        </Parts.Item>
      );
    })}
  </>
);

/**
 * Menu do botão direito sobre `children`. `items` é lido ao abrir, depois de `onOpen`,
 * que recebe o elemento sob o ponteiro.
 */
export function ContextMenu({
  items,
  onOpen,
  className,
  children,
}: {
  items: () => MenuEntry[];
  onOpen: (target: Element) => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <BaseContextMenu.Root>
      <BaseContextMenu.Trigger
        className={className}
        // no toque, segurar já é o gesto de arrastar
        onTouchStart={(event) => event.preventBaseUIHandler()}
        onContextMenuCapture={(event) => onOpen(event.target as Element)}
      >
        {children}
      </BaseContextMenu.Trigger>
      <BaseContextMenu.Portal>
        <BaseContextMenu.Positioner style={{ zIndex: 50 }}>
          <BaseContextMenu.Popup className={css.menuPopup}>
            <MenuItems items={items()} parts={BaseContextMenu} />
          </BaseContextMenu.Popup>
        </BaseContextMenu.Positioner>
      </BaseContextMenu.Portal>
    </BaseContextMenu.Root>
  );
}

/** Menu de ações; `trigger` é o conteúdo do botão que abre. */
export function ActionMenu({
  label,
  trigger,
  items,
  iconOnly = true,
}: {
  label: string;
  trigger: ReactNode;
  items: MenuEntry[];
  iconOnly?: boolean;
}) {
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label={label}
        title={label}
        render={
          <OLButton
            variant="ghost"
            size={iconOnly ? 'icon-sm' : 'sm'}
            data-variant="ghost"
          />
        }
      >
        {trigger}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={6} style={{ zIndex: 50 }}>
          {/* a biblioteca fixa o popup na tela; quem posiciona aqui é o Positioner */}
          <Menu.Popup
            style={{ position: 'static' }}
            render={<div className={css.menuPopup} />}
          >
            <MenuItems items={items} />
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

/** Diálogo com formulário curto; quem usa controla quando fecha. */
export function FormDialog({
  title,
  onClose,
  wide,
  children,
}: {
  title: string;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        style={
          wide
            ? {
                width: 'min(880px, calc(100vw - 32px))',
                maxWidth: 'none',
                maxHeight: 'calc(100dvh - 32px)',
                overflowY: 'auto',
              }
            : undefined
        }
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

export function Field(props: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  description?: ReactNode;
  multiline?: boolean;
  /** Altura do campo de várias linhas. */
  rows?: number;
  type?: string;
  isRequired?: boolean;
  placeholder?: string;
  isDisabled?: boolean;
  minimum?: string;
  onBlur?: () => void;
  /** Texto fixo antes do valor, como o endereço do site. */
  prefix?: string;
  /** Tamanho recomendado: mostra um contador, sem impedir de passar. */
  idealLength?: number;
}) {
  const id = useId();
  const common = {
    id,
    value: props.value,
    required: props.isRequired,
    disabled: props.isDisabled,
    placeholder: props.placeholder,
    onBlur: props.onBlur,
    'aria-describedby': props.description ? `${id}-d` : undefined,
  };
  return (
    <div className={styles.field}>
      <span className={styles.labelRow}>
        <label className={styles.label} htmlFor={id}>
          {props.label}
          {props.isRequired ? ' *' : ''}
        </label>
        {props.idealLength && (
          <span
            className={styles.value}
            data-over={props.value.length > props.idealLength || undefined}
            title={`Ideal: até ${props.idealLength} letras`}
          >
            {props.value.length}/{props.idealLength}
          </span>
        )}
      </span>
      {props.multiline ? (
        <Textarea
          {...common}
          rows={props.rows ?? 4}
          style={{ resize: 'vertical' }}
          onChange={(event) => props.onChange(event.target.value)}
        />
      ) : props.prefix ? (
        <span className={styles.prefixed}>
          <span aria-hidden>{props.prefix}</span>
          <Input
            {...common}
            type={props.type}
            onChange={(event) => props.onChange(event.target.value)}
          />
        </span>
      ) : (
        <Input
          {...common}
          type={props.type}
          min={props.minimum}
          onChange={(event) => props.onChange(event.target.value)}
        />
      )}
      {props.description && (
        <span id={`${id}-d`} className={styles.help}>
          {props.description}
        </span>
      )}
    </div>
  );
}

export function SelectField(props: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string; style?: CSSProperties }[];
  description?: ReactNode;
  isDisabled?: boolean;
  /** O rótulo fica só para leitores de tela (campo dentro de tabela). */
  isLabelHidden?: boolean;
}) {
  const id = useId();
  return (
    <div className={styles.field}>
      <span className={props.isLabelHidden ? styles.srOnly : styles.label} id={`${id}-l`}>
        {props.label}
      </span>
      <Select
        items={props.options}
        value={props.value}
        disabled={props.isDisabled}
        onValueChange={(value) => props.onChange(String(value ?? ''))}
      >
        <SelectTrigger
          aria-labelledby={`${id}-l`}
          aria-describedby={props.description ? `${id}-d` : undefined}
          style={{ width: '100%', fontFamily: 'inherit', color: 'inherit' }}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent
          alignItemWithTrigger={false}
          render={<div className={css.selectPopup} />}
        >
          {props.options.map((option) => (
            <SelectItem key={option.value} value={option.value} style={option.style}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {props.description && (
        <span id={`${id}-d`} className={styles.help}>
          {props.description}
        </span>
      )}
    </div>
  );
}

export function Check(props: {
  children: ReactNode;
  isSelected: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className={styles.checkbox}>
      <Checkbox
        checked={props.isSelected}
        onCheckedChange={(value) => props.onChange(value)}
      />
      <span>{props.children}</span>
    </label>
  );
}

type Tone = keyof typeof statusColors;
export function Badge({
  tone = 'neutral',
  children,
}: {
  tone?: Tone;
  children: ReactNode;
}) {
  return <OLBadge data-tone={tone}>{children}</OLBadge>;
}

export const Table = (props: ComponentProps<'table'>) => (
  <div className={styles.tableBox}>
    <OLTable {...props} />
  </div>
);
/** Célula que quebra linha: títulos, URLs e resumos do CMS são longos. */
export const Td = (props: ComponentProps<'td'>) => (
  <TableCell
    {...props}
    style={{
      whiteSpace: 'normal',
      overflowWrap: 'anywhere',
      minWidth: '6rem',
      ...props.style,
    }}
  />
);
export { TableBody, TableHead as Th, TableHeader, TableRow as Tr };

export function ErrorBox({ error }: { error: unknown }) {
  if (!error) return null;
  const message =
    error instanceof ApiError
      ? `${error.title}: ${error.message}`
      : (error as Error).message;
  return (
    <div role="alert" className={styles.alert.error}>
      {message}
    </div>
  );
}

export function PageHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className={styles.pageHead}>
      <h1>{title}</h1>
      <div className={styles.row}>{children}</div>
    </div>
  );
}

export const statusTone = (status?: string): Tone =>
  status === 'PUBLISHED' ||
  status === 'ACTIVE' ||
  status === 'HEALTHY' ||
  status === 'READY'
    ? 'ok'
    : status === 'IN_REVIEW' || status === 'APPROVED' || status === 'SCHEDULED'
      ? 'info'
      : status === 'DRAFT' ||
          status === 'INSTALLING' ||
          status === 'DEGRADED' ||
          status === 'PENDING'
        ? 'warn'
        : status === 'FAILED' || status === 'DOWN'
          ? 'danger'
          : 'neutral';

/* ------------------------------------------------------------------ confirmação */

interface Question {
  title: string;
  detail?: string;
  action: string;
  danger: boolean;
  run: () => void;
}
const useQuestion = create<{ question: Question | null; open: boolean }>(() => ({
  question: null,
  open: false,
}));

/**
 * Pede confirmação antes de executar `run` (o diálogo é o <ConfirmHost/>, montado uma vez
 * no
 * Shell).
 */
export const ask = (
  title: string,
  run: () => void,
  options: { action?: string; detail?: string; danger?: boolean } = {},
) =>
  useQuestion.setState({
    open: true,
    question: {
      title,
      run,
      detail: options.detail,
      action: options.action ?? 'Excluir',
      danger: options.danger ?? true,
    },
  });

export function ConfirmHost() {
  const { question, open } = useQuestion();
  const close = () => useQuestion.setState({ open: false });
  return (
    <AlertDialog
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) close();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{question?.title}</AlertDialogTitle>
          {question?.detail && (
            <AlertDialogDescription>{question.detail}</AlertDialogDescription>
          )}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            variant={question?.danger ? 'destructive' : 'default'}
            onClick={() => {
              close();
              question?.run();
            }}
          >
            {question?.action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export { styles };
