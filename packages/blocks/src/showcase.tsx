import { Check } from 'lucide-react';
import type { CSSProperties } from 'react';
import {
  Action,
  Actions,
  BlockHead,
  BlockIcon,
  Grid,
  itemsOf,
  linesOf,
  Paragraphs,
  Picture,
  safeHref,
  textOf,
  type BlockProps,
} from './shared';

export function Hero({ id, props }: BlockProps) {
  const image = textOf(props.image);
  // sem imagem, "ao lado" e "ao fundo" deixariam um buraco
  const look = image ? textOf(props.look) || 'SIDE' : 'CENTER';
  const Title = props.isPageTitle === false ? 'h2' : 'h1';
  const isCover = look === 'COVER';
  const cover = isCover
    ? ({ '--cover': `url(${JSON.stringify(image)})` } as CSSProperties)
    : undefined;
  return (
    <div className="cms-hero" data-look={look} style={cover}>
      <div className="cms-hero-text">
        <Title>{textOf(props.title)}</Title>
        <Paragraphs text={props.text} />
        <Actions id={id} props={props} />
      </div>
      {image && !isCover && <Picture src={image} alt={props.imageAlt} />}
    </div>
  );
}

export function CallToAction({ id, props }: BlockProps) {
  return (
    <div
      className="cms-cta"
      data-tone={textOf(props.tone) || 'PRIMARY'}
      data-align={textOf(props.align) || 'CENTER'}
    >
      <div>
        <h2>{textOf(props.title)}</h2>
        <Paragraphs text={props.text} />
      </div>
      <Actions id={id} props={props} />
    </div>
  );
}

export function ImageText({ id, props }: BlockProps) {
  return (
    <div className="cms-split" data-side={textOf(props.side) || 'LEFT'}>
      <Picture src={props.image} alt={props.imageAlt} ratio={props.ratio} />
      <div className="cms-prose">
        <h2>{textOf(props.title)}</h2>
        <Paragraphs text={props.text} />
        <Actions id={id} props={props} />
      </div>
    </div>
  );
}

export function Features({ props }: BlockProps) {
  return (
    <div className="cms-block">
      <BlockHead props={props} />
      <Grid columns={props.columns} className="cms-features">
        {itemsOf(props.items).map((item, i) => (
          <li key={i}>
            <BlockIcon name={item.icon} size={28} />
            <h3>{textOf(item.title)}</h3>
            <Paragraphs text={item.text} />
          </li>
        ))}
      </Grid>
    </div>
  );
}

export function Cards({ id, props }: BlockProps) {
  return (
    <div className="cms-block">
      <BlockHead props={props} />
      <Grid columns={props.columns} minimum={220}>
        {itemsOf(props.items).map((item, i) => (
          <li key={i} className="cms-card">
            <Picture src={item.image} ratio="16/9" />
            <div className="cms-prose">
              <h3>
                {textOf(item.href) ? (
                  <a href={safeHref(item.href)} data-track={`card:${id}:${i}`}>
                    {textOf(item.title)}
                  </a>
                ) : (
                  textOf(item.title)
                )}
              </h3>
              <Paragraphs text={item.text} />
              {textOf(item.href) && textOf(item.linkLabel) && (
                <span className="cms-more" aria-hidden>
                  {textOf(item.linkLabel)}
                </span>
              )}
            </div>
          </li>
        ))}
      </Grid>
    </div>
  );
}

export function Steps({ props }: BlockProps) {
  const items = itemsOf(props.items);
  return (
    <div className="cms-block">
      <BlockHead props={props} />
      <Grid as="ol" columns={items.length || 1} className="cms-steps">
        {items.map((item, i) => (
          <li key={i}>
            <span className="cms-step-number" aria-hidden>
              {i + 1}
            </span>
            <h3>{textOf(item.title)}</h3>
            <Paragraphs text={item.text} />
          </li>
        ))}
      </Grid>
    </div>
  );
}

export function Stats({ props }: BlockProps) {
  const items = itemsOf(props.items);
  return (
    <div className="cms-block">
      <BlockHead props={props} />
      <Grid as="dl" columns={items.length || 1} minimum={140} className="cms-stats">
        {items.map((item, i) => (
          <div key={i}>
            <dt>{textOf(item.label)}</dt>
            <dd>{textOf(item.value)}</dd>
          </div>
        ))}
      </Grid>
    </div>
  );
}

export function Testimonials({ props }: BlockProps) {
  return (
    <div className="cms-block">
      <BlockHead props={props} />
      <Grid columns={props.columns} minimum={240}>
        {itemsOf(props.items).map((item, i) => (
          <li key={i} className="cms-panel">
            <figure className="cms-testimonial">
              <blockquote>
                <Paragraphs text={item.text} />
              </blockquote>
              <figcaption>
                {textOf(item.photo) && (
                  <img src={textOf(item.photo)} alt="" loading="lazy" />
                )}
                <span>
                  <strong>{textOf(item.name)}</strong>
                  {textOf(item.role) && <small>{textOf(item.role)}</small>}
                </span>
              </figcaption>
            </figure>
          </li>
        ))}
      </Grid>
    </div>
  );
}

export function Pricing({ id, props }: BlockProps) {
  const items = itemsOf(props.items);
  return (
    <div className="cms-block">
      <BlockHead props={props} />
      <Grid columns={Math.min(items.length || 1, 4)} minimum={230} className="cms-plans">
        {items.map((item, i) => (
          <li
            key={i}
            className="cms-panel cms-plan"
            data-featured={item.isFeatured === true || undefined}
          >
            <h3>{textOf(item.name)}</h3>
            {item.isFeatured === true && textOf(item.featuredLabel) && (
              <span className="cms-tag">{textOf(item.featuredLabel)}</span>
            )}
            <p className="cms-price">
              <strong>{textOf(item.price)}</strong> {textOf(item.period)}
            </p>
            {textOf(item.text) && <p className="cms-note">{textOf(item.text)}</p>}
            <ul>
              {linesOf(item.features).map((feature, j) => (
                <li key={j}>
                  <Check size={18} aria-hidden />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
            <Action
              id={`${id}:${i}`}
              label={item.buttonLabel}
              href={item.buttonHref}
              variant={item.isFeatured === true ? 'PRIMARY' : 'SECONDARY'}
            />
          </li>
        ))}
      </Grid>
    </div>
  );
}

export function Team({ props }: BlockProps) {
  return (
    <div className="cms-block">
      <BlockHead props={props} />
      <Grid columns={props.columns} minimum={160} className="cms-team">
        {itemsOf(props.items).map((item, i) => (
          <li key={i}>
            {textOf(item.photo) ? (
              <Picture src={item.photo} ratio="1/1" />
            ) : (
              <span className="cms-initial" aria-hidden>
                {textOf(item.name).charAt(0)}
              </span>
            )}
            <h3>{textOf(item.name)}</h3>
            {textOf(item.role) && <p className="cms-note">{textOf(item.role)}</p>}
            <Paragraphs text={item.text} />
          </li>
        ))}
      </Grid>
    </div>
  );
}
