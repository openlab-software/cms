import { useEffect } from 'react';
import { COMMANDS, matchesKeys, WORKS_WHILE_TYPING, type CommandScope } from './commands';
import { moveWithArrows } from './moveWithArrows';
import { useEditor } from './store';
import { find } from './tree';

const TYPING =
  'input, textarea, select, [contenteditable], [role="combobox"], [role="listbox"], ' +
  '[role="checkbox"]';
const OVERLAY = '[role="dialog"], [role="alertdialog"], [role="menu"]';

/** Teclado do editor: os atalhos de commands.ts, Esc e as setas no bloco selecionado. */
export function useShortcuts(scope: CommandScope, onEscape: () => void) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const { dragging, selection, doc, select } = useEditor.getState();
      // durante o arraste, Esc só cancela o arraste
      if (dragging || event.defaultPrevented) return;
      const target = event.target as HTMLElement;
      if (target.closest(OVERLAY)) return;
      const isTyping = !!target.closest(TYPING);
      const command = COMMANDS.find(
        (candidate) =>
          candidate.keys &&
          matchesKeys(event, candidate.keys) &&
          (!isTyping || WORKS_WHILE_TYPING.has(candidate.id)) &&
          candidate.isAvailable(scope),
      );
      // num botão ou link, Enter é o clique dele
      const isPress = event.key === 'Enter' && !!target.closest('button, a, summary');
      // texto marcado num painel: copiar é do navegador
      const copiesText = command?.id === 'copy' && !!window.getSelection()?.toString();
      if (command && !isPress && !copiesText) {
        event.preventDefault();
        command.run(scope);
        return;
      }
      if (isTyping) return;
      if (event.key === 'Escape') {
        select(null);
        onEscape();
        return;
      }
      // fora do canvas, as setas são dos botões e das listas
      const isCanvas = target === document.body || !!target.closest('[data-canvas]');
      const node = selection.length === 1 && doc ? find(doc.tree, selection[0]) : null;
      const hasModifier =
        event.ctrlKey || event.metaKey || event.altKey || event.shiftKey;
      if (isCanvas && !hasModifier && node && !node.locked && scope.editable)
        moveWithArrows(event, node.id, scope.types);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [scope, onEscape]);
}
