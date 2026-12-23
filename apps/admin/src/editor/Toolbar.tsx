import {
  CalendarClock,
  ChevronDown,
  Ellipsis,
  ExternalLink,
  MessageSquareWarning,
  Pencil,
  Send,
  Trash2,
  TriangleAlert,
  Undo2,
} from 'lucide-react';
import { ActionMenu, Button, type MenuEntry } from '@/ui/components';
import * as css from './editor.css';
import { useEditor } from './store';

/** Zoom do canvas: "Ajustar" acompanha o espaço entre os painéis. */
export function ZoomMenu() {
  const zoom = useEditor((state) => state.zoom);
  const scale = useEditor((state) => state.scale);
  const setZoom = useEditor((state) => state.setZoom);
  return (
    <ActionMenu
      label="Zoom do canvas"
      iconOnly={false}
      trigger={
        <>
          <span className={css.zoomValue}>{Math.round(scale * 100)}%</span>
          <ChevronDown aria-hidden />
        </>
      }
      items={[
        {
          label: 'Ajustar ao espaço',
          checked: zoom === 'fit',
          onSelect: () => setZoom('fit'),
        },
        ...[0.5, 0.75, 1].map((level) => ({
          label: `${level * 100}%`,
          checked: zoom === level,
          onSelect: () => setZoom(level),
        })),
      ]}
    />
  );
}

/** Uma ação principal por etapa do fluxo editorial; as demais ficam no menu ao lado. */
export function WorkflowActions(props: {
  status?: string;
  hasDraft: boolean;
  requireApproval: boolean;
  busy: boolean;
  siteHref?: string;
  onAction: (action: string) => void;
  onCreateDraft: () => void;
  onDiscard: () => void;
}) {
  const item = (
    label: string,
    action: string,
    icon: typeof Send,
    danger = false,
  ): MenuEntry => ({
    label,
    icon,
    danger,
    isDisabled: props.busy,
    onSelect: () => props.onAction(action),
  });
  let main: [string, string] | null = null;
  let menu: MenuEntry[] = [];
  if (props.hasDraft) {
    switch (props.status) {
      case 'DRAFT':
        main = props.requireApproval
          ? ['Enviar para revisão', 'SUBMIT']
          : ['Publicar', 'PUBLISH'];
        menu = [
          ...(props.requireApproval ? [] : [item('Enviar para revisão', 'SUBMIT', Send)]),
          item('Agendar…', 'SCHEDULE', CalendarClock),
          ...(props.requireApproval
            ? [item('Publicação emergencial…', 'EMERGENCY', TriangleAlert, true)]
            : []),
          {
            label: 'Descartar rascunho',
            icon: Trash2,
            danger: true,
            isDisabled: props.busy,
            onSelect: props.onDiscard,
          },
        ];
        break;
      case 'IN_REVIEW':
        main = ['Aprovar', 'APPROVE'];
        menu = [
          item('Pedir alterações…', 'REQUEST_CHANGES', MessageSquareWarning),
          item('Retirar da revisão', 'WITHDRAW', Undo2),
        ];
        break;
      case 'APPROVED':
        main = ['Publicar', 'PUBLISH'];
        menu = [
          item('Agendar…', 'SCHEDULE', CalendarClock),
          item('Voltar a editar', 'WITHDRAW', Pencil),
        ];
        break;
      case 'SCHEDULED':
        main = ['Publicar agora', 'PUBLISH'];
        menu = [item('Cancelar agendamento', 'CANCEL_SCHEDULE', Undo2)];
        break;
    }
  }
  if (props.siteHref)
    menu = [
      { label: 'Ver no site', icon: ExternalLink, href: props.siteHref },
      ...(menu.length ? ['separator' as const] : []),
      ...menu,
    ];
  return (
    <>
      {!props.hasDraft && (
        <Button variant="primary" isDisabled={props.busy} onPress={props.onCreateDraft}>
          Criar rascunho
        </Button>
      )}
      {main && (
        <Button
          variant="primary"
          isDisabled={props.busy}
          onPress={() => props.onAction(main[1])}
        >
          {main[0]}
        </Button>
      )}
      {menu.length > 0 && (
        <ActionMenu label="Mais ações" trigger={<Ellipsis aria-hidden />} items={menu} />
      )}
    </>
  );
}
