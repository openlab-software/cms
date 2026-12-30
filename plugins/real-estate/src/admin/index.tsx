import {
  defineAdmin,
  OpenItem,
  Photo,
  plural,
  reais,
  State,
  type AdminItem,
  type ItemData,
  type ItemsProps,
  type RowsProps,
} from '@cms/plugin-sdk/admin';
import { listOf, textOf } from '@cms/plugin-sdk/ui';
import './styles.css';

const measures = (data: ItemData) =>
  [
    data.area ? `${textOf(data.area)} m²` : '',
    data.bedrooms ? plural(Number(data.bedrooms), 'quarto', 'quartos') : '',
    data.bathrooms ? plural(Number(data.bathrooms), 'banheiro', 'banheiros') : '',
    data.parking ? plural(Number(data.parking), 'vaga', 'vagas') : '',
  ].filter(Boolean);
const addressOf = (data: ItemData) =>
  [data.district, data.city].map(textOf).filter(Boolean).join(', ');
/** O que costuma fazer o anúncio render menos contatos. */
const gapsOf = (data: ItemData) =>
  [
    !data.imageUrl && 'foto principal',
    listOf(data.gallery).length === 0 && 'mais fotos',
    !data.area && 'área',
    !data.content && 'descrição',
  ].filter(Boolean) as string[];
const isRent = (data: ItemData) => data.purpose === 'ALUGUEL';

/** Duas carteiras, venda e aluguel, com o que falta em cada anúncio. */
function Portfolio({ items, onOpen }: ItemsProps) {
  const wallet = (title: string, properties: AdminItem[]) =>
    properties.length > 0 && (
      <section>
        <h2>
          {title} <span className="plug-num">{properties.length}</span>
        </h2>
        {properties.map((property) => (
          <article key={property.id} className="plug-hit">
            <div className="estate-photo">
              <Photo src={property.imageUrl} />
            </div>
            <div>
              <b className="plug-num">
                {reais(property.price)}
                {isRent(property) && ' por mês'}
              </b>
              <h3>
                <OpenItem item={property} onOpen={onOpen} />
              </h3>
              <p className="plug-muted">
                {[textOf(property.kind), addressOf(property)].filter(Boolean).join(', ')}
              </p>
              <p>{measures(property).join(', ')}</p>
              <p className="estate-foot">
                <State item={property} />
                <span className="plug-small">{textOf(property.reference)}</span>
                {gapsOf(property).length > 0 && (
                  <span className="plug-small">Falta: {gapsOf(property).join(', ')}</span>
                )}
              </p>
            </div>
          </article>
        ))}
      </section>
    );
  return (
    <div className="estate-wallets">
      {wallet(
        'Venda',
        items.filter((item) => !isRent(item)),
      )}
      {wallet('Aluguel', items.filter(isRent))}
    </div>
  );
}

/** A placa na frente do imóvel. */
const Preview = ({ data }: { data: ItemData }) => (
  <div className="estate-sign">
    <strong>{isRent(data) ? 'Aluga-se' : 'Vende-se'}</strong>
    <div>
      <b>{textOf(data.title) || 'Título do anúncio'}</b>
      <span>
        {[textOf(data.kind) || 'Apartamento', addressOf(data)].filter(Boolean).join(', ')}
      </span>
      <span>{measures(data).join(', ')}</span>
    </div>
    <div>
      <b className="plug-num">{reais(data.price)}</b>
      {gapsOf(data).length > 0 && <span>Falta: {gapsOf(data).join(', ')}</span>}
    </div>
  </div>
);

const Leads = ({ rows, actions }: RowsProps) => (
  <ul className="estate-leads plug-list">
    {[...rows]
      .sort((left, right) => Number(left.Atendido) - Number(right.Atendido))
      .map((lead) => (
        <li key={textOf(lead.id)} data-new={lead.Atendido !== true || undefined}>
          <div>
            <h3>{textOf(lead.Nome)}</h3>
            <p>{textOf(lead.Imóvel)}</p>
            <p className="plug-muted">{textOf(lead.Data)}</p>
          </div>
          <p className="estate-message">
            {textOf(lead.Mensagem) || 'Não deixou mensagem.'}
          </p>
          <div className="estate-reach">
            <a href={`tel:${textOf(lead.Telefone).replace(/[^+\d]/g, '')}`}>
              {textOf(lead.Telefone)}
            </a>
            <a href={`mailto:${textOf(lead['E-mail'])}`}>{textOf(lead['E-mail'])}</a>
            {lead.Atendido === true ? (
              <span className="plug-muted">Atendido</span>
            ) : (
              actions(lead)
            )}
          </div>
        </li>
      ))}
  </ul>
);

export default defineAdmin({
  collections: {
    properties: {
      addLabel: 'Anunciar imóvel',
      emptyMessage: 'Nenhum imóvel na carteira. Cadastre o primeiro anúncio.',
      searchLabel: 'Buscar imóvel',
      List: Portfolio,
      Preview,
      layout: 'stage',
      sections: [
        { title: 'Negócio', fields: ['purpose', 'kind', 'price', 'condoFee'] },
        { title: 'Anúncio', fields: ['title', 'reference', 'summary'] },
        { title: 'Endereço', fields: ['city', 'district'] },
        { title: 'Medidas', fields: ['area', 'bedrooms', 'bathrooms', 'parking'] },
        { title: 'Fotos', fields: ['imageUrl', 'gallery'] },
        { title: 'Descrição', fields: ['content'] },
      ],
    },
  },
  views: { 'list-leads': Leads },
});
