import { useEffect, useState } from 'react';
import { BlockHead, Missing, textOf, type BlockProps } from './shared';

const UNITS: [string, string, number][] = [
  ['dia', 'dias', 86_400],
  ['hora', 'horas', 3_600],
  ['minuto', 'minutos', 60],
  ['segundo', 'segundos', 1],
];

export function Countdown({ props, ctx: context }: BlockProps) {
  const target = Date.parse(textOf(props.date));
  // a hora só entra no navegador: a do servidor já teria passado quando a página abrisse
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  if (Number.isNaN(target))
    return <Missing ctx={context}>Escolha a data da contagem em Propriedades</Missing>;
  const isOver = now !== null && now >= target;
  let left = now === null ? 0 : Math.max(0, Math.floor((target - now) / 1000));
  return (
    <div className="cms-block cms-countdown">
      <BlockHead props={props} />
      {isOver ? (
        <p>{textOf(props.endText)}</p>
      ) : (
        <div role="timer" className="cms-countdown-units">
          {UNITS.map(([one, many, seconds]) => {
            const amount = Math.floor(left / seconds);
            left %= seconds;
            return (
              <span key={one}>
                <strong>{now === null ? '–' : String(amount).padStart(2, '0')}</strong>
                {amount === 1 ? one : many}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
