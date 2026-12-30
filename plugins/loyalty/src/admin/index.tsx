import {
  defineAdmin,
  numberOf,
  OpenItem,
  Photo,
  State,
  type ItemData,
  type ItemsProps,
  type RowsProps,
} from '@cms/plugin-sdk/admin';
import { textOf } from '@cms/plugin-sdk/ui';
import './styles.css';

const points = (value: unknown) => {
  const amount = numberOf(value);
  return `${amount.toLocaleString('pt-BR')} ${amount === 1 ? 'ponto' : 'pontos'}`;
};

/** Escada: a recompensa mais fácil primeiro, e quanto falta até a próxima. */
function Ladder({ items, onOpen }: ItemsProps) {
  const rewards = [...items].sort(
    (left, right) => numberOf(left.points) - numberOf(right.points),
  );
  const highest = Math.max(1, ...rewards.map((reward) => numberOf(reward.points)));
  return (
    <ol className="club-ladder plug-list">
      {rewards.map((reward) => (
        <li key={reward.id} className="plug-hit">
          <div
            className="club-step"
            style={{
              ['--reach' as string]: `${(numberOf(reward.points) / highest) * 100}%`,
            }}
          >
            <b className="plug-num">{points(reward.points)}</b>
          </div>
          <div>
            <OpenItem item={reward} onOpen={onOpen} />
            <p className="plug-muted">{textOf(reward.summary)}</p>
          </div>
          <State item={reward} />
        </li>
      ))}
    </ol>
  );
}

const Preview = ({ data }: { data: ItemData }) => (
  <div className="club-ticket">
    <div>
      <strong>{textOf(data.title) || 'Recompensa'}</strong>
      <p>{textOf(data.summary)}</p>
      {!!data.imageUrl && (
        <div className="club-photo">
          <Photo src={data.imageUrl} />
        </div>
      )}
    </div>
    <b className="plug-num">{points(data.points)}</b>
  </div>
);

const Coupons = ({ rows, actions }: RowsProps) => (
  <ul className="club-coupons plug-list">
    {rows.map((coupon) => (
      <li key={textOf(coupon.id)} data-over={coupon.Situação !== 'Ativo' || undefined}>
        <div>
          <b>{textOf(coupon.Desconto)}</b>
          <span>{coupon.Situação === 'Ativo' ? 'de desconto' : 'encerrado'}</span>
        </div>
        <div>
          <code>{textOf(coupon.Cupom)}</code>
          <p>
            Usado {textOf(coupon.Usos)}
            {!!coupon['Compra mínima'] &&
              `, mínimo de ${textOf(coupon['Compra mínima'])}`}
            {!!coupon['Vale até'] && `, até ${textOf(coupon['Vale até'])}`}
          </p>
          {coupon.Situação === 'Ativo' && actions(coupon)}
        </div>
      </li>
    ))}
  </ul>
);

function Members({ rows }: RowsProps) {
  const members = [...rows].sort(
    (left, right) => numberOf(right.Pontos) - numberOf(left.Pontos),
  );
  return (
    <ol className="club-members plug-list">
      {members.map((member) => (
        <li key={textOf(member.id)}>
          <b className="plug-num">{points(member.Pontos)}</b>
          <span>
            <strong>{textOf(member.Nome)}</strong>
            <span className="plug-muted">{textOf(member['E-mail'])}</span>
          </span>
          <code>{textOf(member.Código)}</code>
          <span className="plug-muted">desde {textOf(member.Desde)}</span>
        </li>
      ))}
    </ol>
  );
}

export default defineAdmin({
  collections: {
    'loyalty-rewards': {
      addLabel: 'Criar recompensa',
      emptyMessage: 'O clube ainda não tem o que trocar. Crie uma recompensa barata.',
      searchLabel: 'Buscar recompensa',
      List: Ladder,
      Preview,
      layout: 'split',
      sections: [
        { title: 'Troca', fields: ['title', 'points'] },
        { title: 'Apresentação', fields: ['summary', 'imageUrl'] },
      ],
      suggestions: { points: [50, 100, 250, 500, 1000] },
    },
  },
  views: { 'list-coupons': Coupons, 'list-members': Members },
});
