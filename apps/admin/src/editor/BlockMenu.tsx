import type { ReactNode } from 'react';
import { ContextMenu, type MenuEntry } from '@/ui/components';
import { COMMANDS, spellKeys, useCommandScope, type CommandScope } from './commands';
import * as css from './editor.css';
import { useEditor } from './store';

const SECTIONS = [
  ['copy', 'cut', 'paste', 'duplicate'],
  ['rename', 'copy-layout', 'paste-layout'],
  ['side-by-side', 'stack', 'group', 'ungroup', 'parent'],
  ['up', 'down', 'hide', 'show', 'lock', 'unlock'],
  ['remove'],
];

/** As ações que cabem na seleção de agora, em grupos. */
export const blockMenu = (scope: CommandScope): MenuEntry[] =>
  SECTIONS.map((ids) =>
    ids
      .map((id) => COMMANDS.find((command) => command.id === id)!)
      .filter((command) => command.isAvailable(scope))
      .map((command): MenuEntry => ({
        label: command.label,
        icon: command.icon,
        danger: command.danger,
        shortcut: command.keys && spellKeys(command.keys),
        onSelect: () => command.run(scope),
      })),
  )
    .filter((entries) => entries.length > 0)
    .flatMap((entries, i) => (i ? ['separator' as const, ...entries] : entries));

/** Menu do botão direito no canvas e na Estrutura: age no bloco sob o ponteiro. */
export function BlockMenu({ children }: { children: ReactNode }) {
  const scope = useCommandScope();
  // o menu depende da seleção e do documento
  useEditor((state) => state.selection);
  useEditor((state) => state.doc);
  return (
    <ContextMenu
      className={css.menuArea}
      items={() => blockMenu(scope)}
      onOpen={(target) => {
        const holder = target.closest<HTMLElement>(
          '[data-editor-block], [data-outline-id]',
        );
        const id = holder?.dataset.b ?? holder?.dataset.outlineId ?? null;
        const { selection, select } = useEditor.getState();
        if (!id || !selection.includes(id)) select(id);
      }}
    >
      {children}
    </ContextMenu>
  );
}
