import { MapPin, Play } from 'lucide-react';
import {
  BlockHead,
  Grid,
  itemsOf,
  Missing,
  Picture,
  safeHref,
  textOf,
  type BlockProps,
  type Item,
} from './shared';

const withImage = (value: unknown) => itemsOf(value).filter((item) => textOf(item.image));

const Figure = ({ item, ratio }: { item: Item; ratio?: unknown }) => (
  <figure className="cms-figure">
    <Picture src={item.image} alt={item.alt} ratio={ratio} />
    {textOf(item.caption) && <figcaption>{textOf(item.caption)}</figcaption>}
  </figure>
);

export function Gallery({ props, ctx: context }: BlockProps) {
  const items = withImage(props.items);
  return (
    <div className="cms-block">
      <BlockHead props={props} />
      {items.length === 0 && (
        <Missing ctx={context}>Adicione as imagens da galeria em Propriedades</Missing>
      )}
      <Grid columns={props.columns} minimum={140}>
        {items.map((item, i) => (
          <li key={i}>
            <Figure item={item} ratio={props.ratio ?? '1/1'} />
          </li>
        ))}
      </Grid>
    </div>
  );
}

/** Rola de lado com o dedo, o mouse ou as setas do teclado: não precisa de JavaScript. */
export function Carousel({ props, ctx: context }: BlockProps) {
  const items = withImage(props.items);
  return (
    <div className="cms-block">
      <BlockHead props={props} />
      {items.length === 0 ? (
        <Missing ctx={context}>Adicione as imagens do carrossel em Propriedades</Missing>
      ) : (
        <div
          className="cms-carousel"
          role="region"
          aria-label={textOf(props.title) || 'Carrossel de imagens'}
          tabIndex={0}
        >
          {items.map((item, i) => (
            <Figure key={i} item={item} ratio={props.ratio ?? '16/9'} />
          ))}
        </div>
      )}
    </div>
  );
}

export function Logos({ id, props, ctx: context }: BlockProps) {
  const items = withImage(props.items);
  return (
    <div className="cms-block">
      <BlockHead props={props} />
      {items.length === 0 && (
        <Missing ctx={context}>Adicione os logos em Propriedades</Missing>
      )}
      <ul className="cms-logos" data-gray={props.isGray === true || undefined}>
        {items.map((item, i) => {
          const logo = (
            <img src={textOf(item.image)} alt={textOf(item.name)} loading="lazy" />
          );
          return (
            <li key={i}>
              {textOf(item.href) ? (
                <a href={safeHref(item.href)} data-track={`logo:${id}:${i}`}>
                  {logo}
                </a>
              ) : (
                logo
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Endereço comum do YouTube ou do Vimeo → endereço do player. */
function playerOf(address: string) {
  const youtube = address.match(
    /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/,
  )?.[1];
  if (youtube)
    return {
      player: `https://www.youtube-nocookie.com/embed/${youtube}`,
      still: `https://i.ytimg.com/vi/${youtube}/hqdefault.jpg`,
    };
  const vimeo = address.match(/vimeo\.com\/(?:video\/)?(\d+)/)?.[1];
  return vimeo ? { player: `https://player.vimeo.com/video/${vimeo}` } : null;
}

export function Video({ props, ctx: context }: BlockProps) {
  const address = textOf(props.url);
  const title = textOf(props.caption) || 'Vídeo';
  const embed = playerOf(address);
  const isFile = /^(https?:\/\/|\/)\S+\.(mp4|webm|ogv)(\?|$)/i.test(address);
  if (!embed && !isFile)
    return (
      <Missing ctx={context}>
        {address
          ? 'Endereço de vídeo não reconhecido. Use YouTube, Vimeo ou um arquivo .mp4'
          : 'Cole o endereço do vídeo em Propriedades'}
      </Missing>
    );
  const isCanvas = context?.mode === 'canvas';
  return (
    <figure className="cms-figure">
      <div className="cms-frame" style={{ aspectRatio: textOf(props.ratio) || '16/9' }}>
        {isFile ? (
          <video src={address} controls={!isCanvas} preload="metadata" />
        ) : isCanvas ? (
          // no editor, o player engoliria o clique que seleciona o bloco
          <>
            {embed?.still && <img src={embed.still} alt="" />}
            <Play size={48} aria-hidden />
          </>
        ) : (
          <iframe
            src={embed!.player}
            title={title}
            loading="lazy"
            allow="fullscreen; picture-in-picture; encrypted-media"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        )}
      </div>
      {textOf(props.caption) && <figcaption>{textOf(props.caption)}</figcaption>}
    </figure>
  );
}

const MAP_HEIGHT: Record<string, number> = { SM: 240, MD: 360, LG: 480 };
export function MapBlock({ props, ctx: context }: BlockProps) {
  const address = textOf(props.address);
  if (!address)
    return <Missing ctx={context}>Escreva o endereço do mapa em Propriedades</Missing>;
  const query = encodeURIComponent(address);
  return (
    <figure className="cms-figure">
      <div
        className="cms-frame"
        style={{ height: MAP_HEIGHT[textOf(props.height)] ?? MAP_HEIGHT.MD }}
      >
        {context?.mode === 'canvas' ? (
          <span className="cms-frame-note">
            <MapPin size={32} aria-hidden />O mapa aparece aqui no site
          </span>
        ) : (
          <iframe
            src={`https://www.google.com/maps?q=${query}&output=embed`}
            title={`Mapa: ${address}`}
            loading="lazy"
          />
        )}
      </div>
      <figcaption>
        {address}.{' '}
        <a
          className="cms-link"
          href={`https://www.google.com/maps/search/?api=1&query=${query}`}
        >
          Como chegar
        </a>
      </figcaption>
    </figure>
  );
}
