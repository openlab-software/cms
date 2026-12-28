import { ArrowDown, ArrowUp } from 'lucide-react';
import { useState, type PointerEvent } from 'react';
import type { BlockLayout, BlockNode } from '@/lib/api';
import { Button, IconButton, Segmented, styles } from '@/ui/components';
import {
  ChoiceField,
  Labelled,
  MoreOptions,
  StepperField,
  ToggleField,
} from '@/ui/fields';
import * as css from './editor.css';
import {
  columnsOf,
  DEVICES,
  followsSmaller,
  hasOwnOrder,
  isVisibleAt,
  moveVisually,
  placementAt,
  resetOrder,
  setPlacement,
  setVisible,
  visualOrder,
  type Placement,
} from './responsive';
import { useEditor } from './store';
import { find, locate } from './tree';

const FRACTIONS: [string, number][] = [
  ['1/4', 1 / 4],
  ['1/3', 1 / 3],
  ['1/2', 1 / 2],
  ['2/3', 2 / 3],
  ['3/4', 3 / 4],
  ['Toda', 1],
];

/**
 * Tamanho, posição, ordem e visibilidade do bloco em cada tamanho de tela, sem falar em
 * números de coluna.
 */
export function LayoutControls({ node }: { node: BlockNode }) {
  const breakpoint = useEditor((state) => state.breakpoint);
  const setBreakpoint = useEditor((state) => state.setBreakpoint);
  const change = useEditor((state) => state.change);
  const doc = useEditor((state) => state.doc)!;
  const columns = columnsOf(breakpoint);
  const { span, start } = placementAt(node.layout, breakpoint);
  const device = DEVICES.find(
    (candidate) => candidate.value === breakpoint,
  )!.label.toLowerCase();
  const smaller =
    DEVICES[
      DEVICES.findIndex((candidate) => candidate.value === breakpoint) - 1
    ]?.label.toLowerCase();
  const withLayouts = (mutate: (layouts: Record<string, BlockLayout>) => void) =>
    change((draft) => {
      mutate((find(draft.tree, node.id)!.layout ??= {}));
    });
  const place = (wanted: Placement | null) =>
    withLayouts((layouts) => setPlacement(layouts, breakpoint, wanted));

  const starts: Record<string, number | null> = {
    AUTO: null,
    START: 1,
    CENTER: Math.floor((columns - span) / 2) + 1,
    END: columns - span + 1,
  };
  const position = Object.keys(starts).find((key) => starts[key] === start) ?? '';
  const resize = (nextSpan: number) =>
    place({
      span: nextSpan,
      start:
        nextSpan === columns || start === null
          ? null
          : position && position !== 'AUTO'
            ? {
                START: 1,
                CENTER: Math.floor((columns - nextSpan) / 2) + 1,
                END: columns - nextSpan + 1,
              }[position]!
            : Math.min(start, columns - nextSpan + 1),
    });

  const siblings = locate(doc.tree, node.id)!.list;
  const ordered = visualOrder(siblings, breakpoint);
  const rank = ordered.findIndex((sibling) => sibling.id === node.id);
  const shift = (by: -1 | 1) =>
    change((draft) =>
      moveVisually(locate(draft.tree, node.id)!.list, node.id, breakpoint, by),
    );
  return (
    <>
      <section className={css.section} aria-label="Tamanho e posição">
        <div className={css.sectionHead}>
          <h3 className={css.sectionTitle}>Tamanho e posição no {device}</h3>
          <Segmented
            label="Ajustar em"
            value={breakpoint}
            onChange={setBreakpoint}
            items={DEVICES}
          />
        </div>
        <ColumnRuler
          key={breakpoint}
          columns={columns}
          span={span}
          start={start}
          onChange={place}
        />
        <ChoiceField
          label="Largura"
          columns={3}
          value={String(span)}
          onChange={(value) => resize(Number(value))}
          options={FRACTIONS.filter(([, fraction]) =>
            Number.isInteger(columns * fraction),
          ).map(([label, fraction]) => ({ value: String(columns * fraction), label }))}
          description={
            span < columns
              ? 'Blocos seguidos que cabem na mesma linha ficam lado a lado.'
              : 'Para pôr blocos lado a lado, arraste um até a borda lateral do outro.'
          }
        />
        {span < columns && (
          <ChoiceField
            label="Posição"
            columns={2}
            value={position}
            onChange={(value) => place({ span, start: starts[value] })}
            options={[
              {
                value: 'AUTO',
                label: 'Na sequência',
                hint: 'Logo depois do bloco anterior',
              },
              { value: 'START', label: 'À esquerda' },
              { value: 'CENTER', label: 'No centro' },
              { value: 'END', label: 'À direita' },
            ]}
          />
        )}
        {siblings.length > 1 && (
          <Labelled
            label={`Ordem no ${device}`}
            description={
              hasOwnOrder(siblings, breakpoint)
                ? `Diferente da ordem da página, do ${device} para cima.`
                : undefined
            }
          >
            {() => (
              <div className={styles.row}>
                <IconButton
                  variant="secondary"
                  icon={ArrowUp}
                  label="Mostrar antes"
                  isDisabled={rank === 0}
                  onPress={() => shift(-1)}
                />
                <IconButton
                  variant="secondary"
                  icon={ArrowDown}
                  label="Mostrar depois"
                  isDisabled={rank === ordered.length - 1}
                  onPress={() => shift(1)}
                />
                <span className={styles.value}>
                  {rank + 1}º de {ordered.length}
                </span>
                {hasOwnOrder(siblings, breakpoint) && (
                  <Button
                    variant="ghost"
                    onPress={() =>
                      change((draft) =>
                        resetOrder(locate(draft.tree, node.id)!.list, breakpoint),
                      )
                    }
                  >
                    Desfazer ordem
                  </Button>
                )}
              </div>
            )}
          </Labelled>
        )}
        <MoreOptions label="Ajuste fino">
          <StepperField
            label="Largura em colunas"
            value={span}
            minimum={1}
            maximum={columns}
            onChange={(value) => {
              if (value) resize(Math.min(columns, Math.max(1, Math.round(value))));
            }}
          />
          <StepperField
            label="Começa na coluna"
            value={start}
            minimum={1}
            maximum={columns - span + 1}
            placeholder="Auto"
            onChange={(value) =>
              place({
                span,
                start:
                  value === null
                    ? null
                    : Math.min(columns - span + 1, Math.max(1, Math.round(value))),
              })
            }
          />
        </MoreOptions>
        {smaller &&
          (followsSmaller(node.layout, breakpoint) ? (
            <p className={styles.help}>Mesma proporção do {smaller}.</p>
          ) : (
            <div>
              <Button onPress={() => place(null)}>Usar a proporção do {smaller}</Button>
            </div>
          ))}
      </section>
      <section className={css.section} aria-label="Visibilidade">
        <h3 className={css.sectionTitle}>Visibilidade</h3>
        <ToggleField
          label="Mostrar no site"
          value={!node.hidden}
          onChange={(value) =>
            change((draft) => {
              find(draft.tree, node.id)!.hidden = !value;
            })
          }
        />
        {!node.hidden &&
          DEVICES.map(({ value, label }) => (
            <ToggleField
              key={value}
              label={`No ${label.toLowerCase()}`}
              value={isVisibleAt(node.layout, value)}
              onChange={(visible) =>
                withLayouts((layouts) => setVisible(layouts, value, visible))
              }
            />
          ))}
      </section>
    </>
  );
}

/**
 * Régua com as colunas da grade: mostra onde o bloco fica e aceita arrastar para marcar o
 * espaço.
 * Os botões abaixo fazem o mesmo pelo teclado.
 */
function ColumnRuler({
  columns,
  span,
  start,
  onChange,
}: Placement & { columns: number; onChange: (placement: Placement) => void }) {
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null);
  const first = drag ? Math.min(drag.from, drag.to) : (start ?? 1);
  const last = drag ? Math.max(drag.from, drag.to) : first + span - 1;
  const columnAt = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return Math.max(
      1,
      Math.min(
        columns,
        Math.floor(((event.clientX - box.left) / box.width) * columns) + 1,
      ),
    );
  };
  return (
    <div
      className={css.ruler}
      style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}
      aria-hidden
      title="Arraste para marcar o espaço do bloco"
      onPointerDown={(event) => {
        if (event.currentTarget.closest('fieldset')?.disabled) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        const column = columnAt(event);
        setDrag({ from: column, to: column });
      }}
      onPointerMove={(event) => {
        if (drag) setDrag({ ...drag, to: columnAt(event) });
      }}
      onPointerCancel={() => setDrag(null)}
      onPointerUp={() => {
        if (!drag) return;
        const width = last - first + 1;
        onChange({ span: width, start: width === columns ? null : first });
        setDrag(null);
      }}
    >
      {Array.from({ length: columns }, (_item, i) => (
        <span key={i} data-on={i + 1 >= first && i + 1 <= last} />
      ))}
    </div>
  );
}
