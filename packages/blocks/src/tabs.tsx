import { useId, useState, type KeyboardEvent } from 'react';
import { BlockHead, itemsOf, Paragraphs, textOf, type BlockProps } from './shared';

export function Tabs({ props }: BlockProps) {
  const id = useId();
  const [active, setActive] = useState(0);
  const items = itemsOf(props.items);
  const current = Math.min(active, items.length - 1);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (current + step + items.length) % items.length;
    setActive(next);
    (event.currentTarget.children[next] as HTMLElement).focus();
  };
  return (
    <div className="cms-block">
      <BlockHead props={props} />
      <div className="cms-tabs" role="tablist" onKeyDown={onKeyDown}>
        {items.map((item, i) => (
          <button
            key={i}
            type="button"
            role="tab"
            id={`${id}-tab-${i}`}
            aria-controls={`${id}-panel-${i}`}
            aria-selected={i === current}
            tabIndex={i === current ? 0 : -1}
            onClick={() => setActive(i)}
          >
            {textOf(item.title)}
          </button>
        ))}
      </div>
      {items.map((item, i) => (
        <div
          key={i}
          role="tabpanel"
          id={`${id}-panel-${i}`}
          aria-labelledby={`${id}-tab-${i}`}
          hidden={i !== current}
          className="cms-prose"
        >
          <Paragraphs text={item.text} />
        </div>
      ))}
    </div>
  );
}
