import { Clock, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import {
  Action,
  BlockHead,
  itemsOf,
  Missing,
  Paragraphs,
  safeHref,
  textOf,
  type BlockProps,
} from './shared';

export const ButtonGroup = ({ id, props }: BlockProps) => (
  <div className="cms-actions" data-align={textOf(props.align) || 'START'}>
    {itemsOf(props.items).map((item, i) => (
      <Action
        key={i}
        id={`${id}:${i}`}
        label={item.label}
        href={item.href}
        variant={textOf(item.variant)}
      />
    ))}
  </div>
);

/** Itens no formato do menu: "Texto | /endereço", um por linha. */
export function LinkList({ id, props }: BlockProps) {
  const links = textOf(props.links)
    .split('\n')
    .map((line) => line.split('|').map((part) => part.trim()))
    .filter(([label, href]) => label && href);
  return (
    <nav className="cms-links" aria-label={textOf(props.title) || 'Links'}>
      {textOf(props.title) && <h3>{textOf(props.title)}</h3>}
      <ul data-direction={textOf(props.direction) || 'COLUMN'}>
        {links.map(([label, href], i) => (
          <li key={i}>
            <a href={safeHref(href)} data-track={`link:${id}:${href}`}>
              {label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

const NETWORKS: Record<string, string> = {
  INSTAGRAM: 'Instagram',
  FACEBOOK: 'Facebook',
  YOUTUBE: 'YouTube',
  LINKEDIN: 'LinkedIn',
  TIKTOK: 'TikTok',
  X: 'X',
  THREADS: 'Threads',
  PINTEREST: 'Pinterest',
  TELEGRAM: 'Telegram',
  GITHUB: 'GitHub',
};
export function SocialLinks({ id, props, ctx: context }: BlockProps) {
  const items = itemsOf(props.items).filter((item) => textOf(item.href));
  return (
    <div className="cms-social">
      {textOf(props.title) && <h3>{textOf(props.title)}</h3>}
      {items.length === 0 && (
        <Missing ctx={context}>Informe o endereço dos perfis em Propriedades</Missing>
      )}
      <ul>
        {items.map((item, i) => (
          <li key={i}>
            <a
              href={safeHref(item.href)}
              rel="me noopener"
              data-track={`social:${id}:${textOf(item.network)}`}
            >
              {NETWORKS[textOf(item.network)] ?? textOf(item.network)}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function WhatsApp({ id, props, ctx: context }: BlockProps) {
  const phone = textOf(props.phone).replace(/\D/g, '');
  if (!phone)
    return <Missing ctx={context}>Informe o número do WhatsApp em Propriedades</Missing>;
  const message = textOf(props.message);
  // com DDD e sem o código do país, o número é do Brasil
  const number = phone.length <= 11 ? `55${phone}` : phone;
  const isFloating = props.isFloating === true && context?.mode !== 'canvas';
  return (
    <a
      className="cms-button cms-whatsapp"
      data-floating={isFloating || undefined}
      href={
        `https://wa.me/${number}` +
        (message ? `?text=${encodeURIComponent(message)}` : '')
      }
      data-track={`whatsapp:${id}`}
    >
      <MessageCircle size={20} aria-hidden />
      {textOf(props.label) || 'Fale pelo WhatsApp'}
    </a>
  );
}

export function Contact({ props }: BlockProps) {
  const phone = textOf(props.phone);
  const email = textOf(props.email);
  return (
    <div className="cms-block">
      <BlockHead props={props} />
      <address className="cms-contact">
        {textOf(props.address) && (
          <div>
            <MapPin size={20} aria-label="Endereço" />
            <div>
              <Paragraphs text={props.address} />
            </div>
          </div>
        )}
        {phone && (
          <div>
            <Phone size={20} aria-label="Telefone" />
            <a className="cms-link" href={`tel:${phone.replace(/[^\d+]/g, '')}`}>
              {phone}
            </a>
          </div>
        )}
        {email && (
          <div>
            <Mail size={20} aria-label="E-mail" />
            <a className="cms-link" href={`mailto:${email}`}>
              {email}
            </a>
          </div>
        )}
        {textOf(props.hours) && (
          <div>
            <Clock size={20} aria-label="Horário" />
            <div>
              <Paragraphs text={props.hours} />
            </div>
          </div>
        )}
      </address>
    </div>
  );
}
