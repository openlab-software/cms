import { ChevronRight, Keyboard } from 'lucide-react';
import { IconButton } from '@/ui/components';
import { spellKeys, useCommandScope } from './commands';
import * as css from './editor.css';
import { labelOf } from './labels';
import { useEditor } from './store';
import { pathTo } from './tree';

/** Onde a seleção está: da página até o bloco, com um clique para subir. */
export function PathBar({ root }: { root: string }) {
  const { types, editable, openShortcuts } = useCommandScope();
  const doc = useEditor((state) => state.doc);
  const selected = useEditor((state) => state.selected);
  const count = useEditor((state) => state.selection.length);
  const select = useEditor((state) => state.select);
  const path = doc && selected ? pathTo(doc.tree, selected) : [];
  return (
    <footer className={css.pathBar}>
      {count > 1 ? (
        <span className={css.pathHint} role="status">
          {count} blocos selecionados
        </span>
      ) : path.length > 0 ? (
        <nav aria-label="Caminho do bloco" style={{ minWidth: 0 }}>
          <ol className={css.path}>
            <li>
              <button type="button" className={css.pathStep} onClick={() => select(null)}>
                {root}
              </button>
            </li>
            {path.map((node) => (
              <li key={node.id}>
                <ChevronRight size={12} aria-hidden />
                <button
                  type="button"
                  className={css.pathStep}
                  aria-current={node.id === selected || undefined}
                  onClick={() => select(node.id)}
                >
                  {labelOf(node, types)}
                </button>
              </li>
            ))}
          </ol>
        </nav>
      ) : (
        <span className={css.pathHint}>
          {editable
            ? `Duplo clique edita um texto. ${spellKeys('Mod+K')} busca blocos e ações.`
            : 'Clique num bloco para ver as propriedades dele.'}
        </span>
      )}
      <IconButton
        icon={Keyboard}
        label="Atalhos do teclado"
        shortcut="?"
        onPress={openShortcuts}
      />
    </footer>
  );
}
