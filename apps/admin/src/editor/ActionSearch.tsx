import { Search } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { BlockType } from '@/lib/api';
import { plain } from '@/lib/text';
import { FormDialog, styles } from '@/ui/components';
import { Input } from '@openlab-ui/react';
import { blockIcon } from './blockIcons';
import { addBlock, COMMANDS, spellKeys, useCommandScope } from './commands';
import * as css from './editor.css';

interface Result {
  id: string;
  label: string;
  group: string;
  icon: ReactNode;
  keys?: string;
  run: () => void;
}

/** Busca de blocos e ações: digitar, escolher com as setas e Enter. */
export function ActionSearch({
  blocks,
  onClose,
}: {
  blocks: BlockType[];
  onClose: () => void;
}) {
  const scope = useCommandScope();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const search = plain(query.trim());

  const results: Result[] = [
    ...COMMANDS.filter(
      (command) =>
        command.id !== 'actions' &&
        command.isAvailable(scope) &&
        // sem busca, as ações da seleção bastam: as de ver têm botões na tela
        (search || command.group !== 'Ver') &&
        plain(command.label).includes(search),
    ).map((command): Result => ({
      id: command.id,
      label: command.label,
      group: 'Ações',
      icon: <command.icon size={16} aria-hidden />,
      keys: command.keys,
      run: () => command.run(scope),
    })),
    ...(scope.editable ? blocks : [])
      .filter((blockType) => plain(blockType.name).includes(search))
      .map((blockType): Result => {
        const Icon = blockIcon(blockType);
        return {
          id: `add-${blockType.code}`,
          label: blockType.name,
          group: 'Adicionar bloco',
          icon: <Icon size={16} aria-hidden />,
          run: () => addBlock(blockType, scope.types),
        };
      }),
  ];
  const current = Math.min(active, results.length - 1);
  const choose = (result: Result | undefined) => {
    if (!result) return;
    onClose();
    // o foco volta para a página antes: a ação pode abrir um campo no canvas
    requestAnimationFrame(result.run);
  };
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({
      block: 'nearest',
    });
  }, [current]);

  return (
    <FormDialog title="Buscar blocos e ações" onClose={onClose}>
      <div className={css.search}>
        <Search size={16} aria-hidden />
        <Input
          autoFocus
          role="combobox"
          aria-label="Buscar blocos e ações"
          aria-expanded
          aria-controls={id}
          aria-activedescendant={results[current] && `${id}-${results[current].id}`}
          placeholder="Título, duplicar, zoom…"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={(event) => {
            const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
            if (by && results.length) {
              event.preventDefault();
              setActive((current + by + results.length) % results.length);
            }
            if (event.key === 'Enter') {
              event.preventDefault();
              choose(results[current]);
            }
          }}
        />
      </div>
      <div
        ref={list}
        id={id}
        role="listbox"
        aria-label="Resultados"
        className={css.found}
      >
        {results.length === 0 && (
          <p className={styles.help}>Nada com “{query}”. Tente o nome de um bloco.</p>
        )}
        {results.map((result, i) => (
          <div key={result.id} role="presentation">
            {result.group !== results[i - 1]?.group && (
              <div className={css.foundGroup}>{result.group}</div>
            )}
            <div
              id={`${id}-${result.id}`}
              role="option"
              aria-selected={i === current}
              className={css.foundItem}
              onPointerMove={() => setActive(i)}
              onClick={() => choose(result)}
            >
              {result.icon}
              <span>{result.label}</span>
              {result.keys && <kbd className={css.keys}>{spellKeys(result.keys)}</kbd>}
            </div>
          </div>
        ))}
      </div>
    </FormDialog>
  );
}

/** Gestos que não são atalhos de uma ação. */
const GESTURES: [string, string][] = [
  ['Editar o texto no lugar', 'Duplo clique'],
  ['Somar à seleção', 'Shift+clique'],
  ['Mover o bloco selecionado', 'Setas'],
  ['Limpar a seleção', 'Esc'],
  ['Andar pelo canvas', 'Espaço + arrastar'],
  ['Aproximar no ponteiro', `${spellKeys('Mod')}+rolagem`],
];

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const groups = ['Editar', 'Organizar', 'Selecionar', 'Ver'] as const;
  return (
    <FormDialog title="Atalhos do teclado" wide onClose={onClose}>
      <div className={css.shortcuts}>
        <ShortcutList title="No canvas" rows={GESTURES} />
        {groups.map((group) => (
          <ShortcutList
            key={group}
            title={group}
            rows={COMMANDS.filter((command) => command.group === group && command.keys)
              // ligar e desligar têm o mesmo atalho: basta uma linha
              .filter((command) => !['show', 'unlock'].includes(command.id))
              .map((command) => [command.label, spellKeys(command.keys!)])}
          />
        ))}
      </div>
    </FormDialog>
  );
}

const ShortcutList = ({ title, rows }: { title: string; rows: [string, string][] }) => (
  <section className={css.group}>
    <h3 className={css.sectionTitle}>{title}</h3>
    <dl className={css.shortcutList}>
      {rows.map(([label, keys]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>
            <kbd className={css.keys}>{keys}</kbd>
          </dd>
        </div>
      ))}
    </dl>
  </section>
);
