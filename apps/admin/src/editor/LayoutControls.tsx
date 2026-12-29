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
import { rowsOf } from './placement';
import {
  columnsOf,
  DEVICES,
  fitAt,
  followsSmaller,
  hasOwnOrder,
  isVisibleAt,
  moveVisually,
  placementAt,
  resetOrder,
  setFit,
  setPlacement,
  setVisible,
  visualOrder,
  type Placement,
  type Side,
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
const SIDES: Record<string, Side> = { START: 'start', CENTER: 'center', END: 'end' };
/** Blocos sem largura própria: ajustados ao conteúdo, sumiriam ou virariam uma coluna. */
const FILLS_SPACE = new Set([
  'SPACER',
  'DIVIDER',
  'FEATURES',
  'CARDS',
  'STEPS',
  'STATS',
  'TESTIMONIALS',
  'PRICING',
  'TEAM',
  'GALLERY',
  'CAROUSEL',
  'VIDEO',
  'MAP',
]);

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
  /** Largura marcada em colunas: o bloco preenche o espaço. */
  const place = (wanted: Placement | null) =>
    withLayouts((layouts) => {
      if (wanted) setFit(layouts, breakpoint, null);
      setPlacement(layouts, breakpoint, wanted);
    });

  const siblings = locate(doc.tree, node.id)!.list;
  const isAlone = !rowsOf(siblings, breakpoint).some(
    (row) => row.length > 1 && row.some((sibling) => sibling.id === node.id),
  );
  const canFit = !FILLS_SPACE.has(node.type);
  const fit = fitAt(node.layout, breakpoint);
  const startsFor = (width: number): Record<string, number | null> => ({
    AUTO: null,
    START: 1,
    CENTER: Math.floor((columns - width) / 2) + 1,
    END: columns - width + 1,
  });
  const starts = startsFor(span);
  const position = fit
    ? Object.keys(SIDES).find((key) => SIDES[key] === fit)!
    : span === columns
      ? ''
      : (Object.keys(starts).find((key) => starts[key] === start) ?? '');
  const resize = (nextSpan: number) => {
    const keepsFlow = fit ? !isAlone || fit === 'start' : start === null;
    place({
      span: nextSpan,
      start:
        nextSpan === columns || keepsFlow
          ? null
          : (startsFor(nextSpan)[position] ??
            Math.min(start ?? 1, columns - nextSpan + 1)),
    });
  };
  /** Largura do conteúdo. Sozinho na linha, o bloco se alinha em relação a ela toda. */
  const fitTo = (side: Side) =>
    withLayouts((layouts) => {
      if (isAlone) setPlacement(layouts, breakpoint, { span: columns, start: null });
      setFit(layouts, breakpoint, side);
    });
  const widths = [
    ...(canFit || fit
      ? [{ value: 'FIT', label: 'Justa', hint: 'Só a largura do conteúdo' }]
      : []),
    ...FRACTIONS.filter(([, fraction]) => Number.isInteger(columns * fraction)).map(
      ([label, fraction]) => ({ value: String(columns * fraction), label }),
    ),
  ].map((option, i, { length }) =>
    // o último botão ocupa o que sobra da linha de quatro
    i === length - 1
      ? { ...option, style: { gridColumn: `span ${4 - (i % 4)}` } }
      : option,
  );
  const align = (value: string) => {
    if (fit || (span === columns && canFit)) return fitTo(SIDES[value]);
    // sem largura própria, um bloco de linha inteira só tem lado se ficar menor
    const width = span === columns ? columns / 2 : span;
    place({ span: width, start: startsFor(width)[value] });
  };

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
          columns={4}
          value={fit ? 'FIT' : String(span)}
          onChange={(value) =>
            value === 'FIT' ? fitTo(SIDES[position] ?? 'start') : resize(Number(value))
          }
          options={widths}
          description={
            fit
              ? 'O bloco tem só a largura do conteúdo.'
              : span < columns
                ? 'Blocos seguidos que cabem na mesma linha ficam lado a lado.'
                : 'Para pôr blocos lado a lado, arraste um até a borda lateral do outro.'
          }
        />
        <ChoiceField
          label="Posição"
          columns={3}
          value={position}
          onChange={align}
          options={[
            { value: 'START', label: 'Esquerda' },
            { value: 'CENTER', label: 'Centro' },
            { value: 'END', label: 'Direita' },
            ...(span < columns && !fit
              ? [
                  {
                    value: 'AUTO',
                    label: 'Na sequência',
                    hint: 'Logo depois do bloco anterior',
                    style: { gridColumn: '1 / -1' },
                  },
                ]
              : []),
          ]}
          description={
            position
              ? undefined
              : span === columns
                ? `Escolher um lado deixa a largura ${canFit ? 'justa' : 'em 1/2'}.`
                : undefined
          }
        />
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
