import { defineBlock, type BlockRenderProps } from '@cms/plugin-sdk';
import { safeHref, textOf, type ListData } from '@cms/plugin-sdk/ui';

interface Props {
  heading?: string;
}

function RewardList({ props, data }: BlockRenderProps<Props, ListData>) {
  const rewards = data?.items ?? [];
  return (
    <section className="club-rewards">
      {props.heading && <h2>{props.heading}</h2>}
      {rewards.length === 0 && (
        <p className="cms-kit-muted">As recompensas aparecem aqui em breve.</p>
      )}
      <ol>
        {rewards.map((reward) => (
          <li key={reward.id}>
            <p className="club-points">
              <b>{Number(reward.points).toLocaleString('pt-BR')}</b> pontos
            </p>
            <div>
              <h3>{textOf(reward.title)}</h3>
              {textOf(reward.summary) && <p>{textOf(reward.summary)}</p>}
            </div>
            {safeHref(reward.imageUrl) && (
              <img src={safeHref(reward.imageUrl)} alt="" loading="lazy" />
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

export default defineBlock<Props, ListData>({
  rendererKey: 'cms.loyalty/reward-list',
  component: RewardList,
});
