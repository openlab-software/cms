import {
  defineAdmin,
  OpenItem,
  Photo,
  State,
  type ItemData,
  type ItemsProps,
} from '@cms/plugin-sdk/admin';
import { textOf } from '@cms/plugin-sdk/ui';
import './styles.css';

const lengthOf = (minutes: unknown) => {
  const seconds = Math.round((Number(minutes) || 0) * 60);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};
function sourceOf(value: unknown) {
  const address = textOf(value);
  if (!address) return 'Cole o endereço do vídeo';
  try {
    const { hostname, pathname } = new URL(address);
    if (/(^|\.)(youtube\.com|youtu\.be)$/.test(hostname)) return 'Vídeo do YouTube';
    if (/(^|\.)vimeo\.com$/.test(hostname)) return 'Vídeo do Vimeo';
    if (/\.(mp4|webm|ogv)$/i.test(pathname)) return 'Arquivo de vídeo';
  } catch {
    return 'Endereço incompleto: comece com https://';
  }
  return 'Endereço não reconhecido: use YouTube, Vimeo ou um arquivo .mp4';
}

/** Parede de telas: a capa e a duração bastam para achar um vídeo. */
const Wall = ({ items, onOpen }: ItemsProps) => (
  <ul className="videos-wall plug-list">
    {items.map((video) => (
      <li key={video.id} className="plug-hit">
        <div className="videos-screen">
          <Photo src={video.imageUrl} missing="Sem capa" />
          {!!video.minutes && <span>{lengthOf(video.minutes)}</span>}
        </div>
        <OpenItem item={video} onOpen={onOpen} />
        <p>
          <State item={video} />
          <span className="plug-small">{textOf(video.category)}</span>
        </p>
      </li>
    ))}
  </ul>
);

const Preview = ({ data }: { data: ItemData }) => (
  <div className="videos-player">
    <div className="videos-screen">
      <Photo src={data.imageUrl} missing="A capa aparece antes de tocar" />
      {!!data.minutes && <span>{lengthOf(data.minutes)}</span>}
    </div>
    <div>
      <strong>{textOf(data.title) || 'Título do vídeo'}</strong>
      <p>{textOf(data.summary)}</p>
      <p>{sourceOf(data.url)}</p>
    </div>
  </div>
);

export default defineAdmin({
  collections: {
    videos: {
      addLabel: 'Adicionar vídeo',
      emptyMessage: 'O acervo está vazio. Basta o endereço de um vídeo para começar.',
      searchLabel: 'Buscar no acervo',
      List: Wall,
      Preview,
      layout: 'stage',
      sections: [
        { title: 'Vídeo', fields: ['url', 'minutes', 'imageUrl'] },
        { title: 'Na página', fields: ['title', 'category', 'summary'] },
      ],
    },
  },
});
