import { useState } from 'react';
import { defineBlock, type BlockRenderProps } from '@cms/plugin-sdk';
import {
  listOf,
  money,
  safeHref,
  textOf,
  type Item,
  type ListData,
} from '@cms/plugin-sdk/ui';

interface Props {
  heading?: string;
  whatsapp?: string;
  asksTable?: boolean;
}

/** Seções na ordem em que o primeiro prato de cada uma aparece. */
function sectionsOf(dishes: Item[]) {
  const sections = new Map<string, Item[]>();
  for (const dish of dishes) {
    const name = textOf(dish.section);
    sections.set(name, [...(sections.get(name) ?? []), dish]);
  }
  return [...sections];
}

function Quantity({
  name,
  value,
  onChange,
}: {
  name: string;
  value: number;
  onChange: (by: 1 | -1) => void;
}) {
  return (
    <span className="menu-quantity" data-chosen={value > 0 || undefined}>
      <button
        type="button"
        aria-label={`Tirar um: ${name}`}
        disabled={!value}
        onClick={() => onChange(-1)}
      >
        −
      </button>
      <span aria-live="polite">{value}</span>
      <button type="button" aria-label={`Mais um: ${name}`} onClick={() => onChange(1)}>
        +
      </button>
    </span>
  );
}

function DigitalMenu({ props, data, ctx: context }: BlockRenderProps<Props, ListData>) {
  const dishes = data?.items ?? [];
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [table, setTable] = useState('');
  const chosen = dishes.filter(({ id }) => quantities[id]);
  const total = chosen.reduce(
    (sum, { id, price }) => sum + Number(price) * quantities[id],
    0,
  );
  const change = (id: string, by: number) =>
    setQuantities((current) => ({
      ...current,
      [id]: Math.max(0, (current[id] ?? 0) + by),
    }));
  const message = [
    'Olá! Quero pedir:',
    ...chosen.map(({ id, title }) => `${quantities[id]}x ${textOf(title)}`),
    `Total: ${money(total, context.locale)}`,
    table && `Mesa: ${table}`,
  ]
    .filter(Boolean)
    .join('\n');
  const isCanvas = context.mode === 'canvas';
  const sections = sectionsOf(dishes);
  const phone = textOf(props.whatsapp).replace(/\D/g, '');
  return (
    <section className="cms-kit menu-board">
      {props.heading && <h2>{props.heading}</h2>}
      {dishes.length === 0 && (
        <p className="cms-kit-muted">O cardápio ainda está vazio.</p>
      )}
      {sections.length > 1 && (
        <nav className="menu-index" aria-label="Seções do cardápio">
          {sections.map(([section], index) => (
            <a key={section} href={isCanvas ? undefined : `#secao-${index}`}>
              {section}
            </a>
          ))}
        </nav>
      )}
      <div className="menu-sections">
        {sections.map(([section, items], index) => (
          <section key={section} id={`secao-${index}`}>
            <h3>{section}</h3>
            <ul>
              {items.map((dish) => (
                <li key={dish.id} data-missing={dish.isAvailable === false || undefined}>
                  {safeHref(dish.imageUrl) && (
                    <img src={safeHref(dish.imageUrl)} alt="" loading="lazy" />
                  )}
                  <div>
                    <p className="menu-name">
                      <strong>{textOf(dish.title)}</strong>
                      <i aria-hidden="true" />
                      <span>{money(dish.price, context.locale)}</span>
                    </p>
                    {textOf(dish.summary) && <p>{textOf(dish.summary)}</p>}
                    <div className="menu-choose">
                      <span>{listOf<string>(dish.labels).join(', ')}</span>
                      {dish.isAvailable === false ? (
                        <span>Em falta hoje</span>
                      ) : (
                        <Quantity
                          name={textOf(dish.title)}
                          value={quantities[dish.id] ?? 0}
                          onChange={(by) => change(dish.id, by)}
                        />
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {chosen.length > 0 && (
        <div className="menu-order">
          <strong>Total: {money(total, context.locale)}</strong>
          {props.asksTable !== false && (
            <label>
              Mesa (se estiver no restaurante)
              <input
                value={table}
                maxLength={20}
                onChange={(event) => setTable(event.target.value)}
              />
            </label>
          )}
          {phone ? (
            <a
              className="cms-button"
              href={
                isCanvas
                  ? undefined
                  : `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
              }
              target="_blank"
              rel="noreferrer"
            >
              Pedir pelo WhatsApp
            </a>
          ) : (
            <span>Faça o pedido no balcão.</span>
          )}
        </div>
      )}
    </section>
  );
}

export default defineBlock<Props, ListData>({
  rendererKey: 'cms.digital-menu/digital-menu',
  component: DigitalMenu,
});
