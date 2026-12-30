import { useState } from 'react';
import { defineBlock, type BlockRenderProps } from '@cms/plugin-sdk';
import { Prose, safeHref, textOf, type Item } from '@cms/plugin-sdk/ui';
import { minutesOf } from '#minutes';

/** Endereço do player: YouTube sem cookies, Vimeo ou o próprio arquivo. */
function playerOf(value: unknown) {
  let url: URL;
  try {
    url = new URL(textOf(value));
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m)\./, '');
  const segments = url.pathname.split('/').filter(Boolean);
  const youtubeId =
    host === 'youtu.be'
      ? segments[0]
      : host === 'youtube.com'
        ? (url.searchParams.get('v') ?? segments[1])
        : undefined;
  if (youtubeId && /^[\w-]{6,20}$/.test(youtubeId))
    return `https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1`;
  const vimeoId = host === 'vimeo.com' ? segments[0] : undefined;
  if (vimeoId && /^\d+$/.test(vimeoId))
    return `https://player.vimeo.com/video/${vimeoId}?autoplay=1&dnt=1`;
  return null;
}

function VideoDetail({ data: video, ctx: context }: BlockRenderProps<unknown, Item>) {
  const [isPlaying, setIsPlaying] = useState(false);
  if (!video) return null;
  const title = textOf(video.title);
  const player = playerOf(video.url);
  const cover = safeHref(video.imageUrl);
  return (
    <article className="video-room video-page">
      <div className="video-frame">
        {!player ? (
          <video controls preload="metadata" src={safeHref(video.url)} poster={cover} />
        ) : isPlaying ? (
          <iframe
            src={player}
            title={title}
            allow="autoplay; fullscreen; picture-in-picture"
            allowFullScreen
          />
        ) : (
          <button type="button" onClick={() => setIsPlaying(true)}>
            {cover && <img src={cover} alt="" />}
            <span className="cms-button">Assistir</span>
          </button>
        )}
      </div>
      <header>
        <h1>{title}</h1>
        <p>
          {[
            textOf(video.category),
            video.minutes && minutesOf(video.minutes, context.locale),
          ]
            .filter(Boolean)
            .join(', ')}
        </p>
      </header>
      <Prose text={video.summary} />
    </article>
  );
}

export default defineBlock<unknown, Item>({
  rendererKey: 'cms.videos/video-detail',
  component: VideoDetail,
});
