import { useParams } from '@tanstack/react-router';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  ImagePlus,
  Plus,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import {
  siteUrl,
  useAssets,
  useFragments,
  usePageOptions,
  useUpload,
} from '@/lib/content';
import type { Fragment } from '@/lib/api';
import { plain, toPath } from '@/lib/text';
import { Button, ErrorBox, Field, FormDialog, IconButton, styles } from './components';
import { ChoiceField, Labelled, MoreOptions, PickerField, TagsField } from './fields';

/* Seletores que já conhecem o conteúdo do site: páginas, fragmentos e mídia. */

/* ------------------------------------------------------------------ link */

type LinkKind = 'PAGE' | 'URL' | 'EMAIL' | 'PHONE';
const LINK_KINDS = [
  { value: 'PAGE', label: 'Página' },
  { value: 'URL', label: 'Site' },
  { value: 'EMAIL', label: 'E-mail' },
  { value: 'PHONE', label: 'Telefone' },
];

/**
 * Destino de um link. Guarda sempre o texto do href, então valores antigos continuam
 * valendo.
 */
export function LinkField({
  label,
  value,
  onChange,
  description,
}: {
  label: string;
  value: string;
  onChange: (value: string, pageTitle?: string) => void;
  description?: string;
}) {
  const { options, isLoading } = usePageOptions();
  const [chosen, setChosen] = useState<LinkKind | null>(null);
  const detected: LinkKind = value.startsWith('mailto:')
    ? 'EMAIL'
    : value.startsWith('tel:')
      ? 'PHONE'
      : !value || isLoading || options.some((page) => page.path === value)
        ? 'PAGE'
        : 'URL';
  const kind = chosen ?? detected;
  const complete = () => {
    if (/^[^/#?:\s]+\.[a-z]{2,}/i.test(value)) onChange(`https://${value}`);
  };
  return (
    <div className={styles.field}>
      <ChoiceField
        label={label}
        value={kind}
        columns={2}
        onChange={(next) => setChosen(next as LinkKind)}
        options={LINK_KINDS}
        description={description}
      />
      {kind === 'PAGE' && (
        <PickerField
          label="Página de destino"
          value={options.some((page) => page.path === value) ? value : ''}
          isLoading={isLoading}
          placeholder="Escolha a página"
          emptyText="Nenhuma página com esse nome."
          options={options.map((page) => ({
            value: page.path,
            label: page.label,
            hint: page.hint,
          }))}
          onChange={(path) => {
            setChosen(null);
            onChange(path, options.find((page) => page.path === path)?.label);
          }}
        />
      )}
      {kind === 'URL' && (
        <Field
          label="Endereço de destino"
          value={detected === 'URL' ? value : ''}
          placeholder="https://exemplo.com.br"
          onChange={(next) => {
            setChosen('URL');
            onChange(next.trim());
          }}
          onBlur={complete}
        />
      )}
      {kind === 'EMAIL' && (
        <Field
          label="E-mail de destino"
          type="email"
          value={value.startsWith('mailto:') ? value.slice(7) : ''}
          placeholder="contato@exemplo.com.br"
          onChange={(next) => {
            setChosen('EMAIL');
            onChange(next ? `mailto:${next.trim()}` : '');
          }}
        />
      )}
      {kind === 'PHONE' && (
        <Field
          label="Telefone de destino"
          type="tel"
          value={value.startsWith('tel:') ? value.slice(4) : ''}
          placeholder="+55 62 99999-9999"
          onChange={(next) => {
            setChosen('PHONE');
            const digits = next.replace(/[^\d+]/g, '');
            onChange(digits ? `tel:${digits}` : '');
          }}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ itens de menu */

interface MenuLink {
  text: string;
  href: string;
}
/** Formato guardado pelo bloco: um item por linha, "Rótulo | /caminho". */
const parseLinks = (value: string): MenuLink[] =>
  value
    .split('\n')
    .filter((line) => line.trim())
    .map((line) => {
      const at = line.indexOf('|');
      return at < 0
        ? { text: line, href: '' }
        : { text: line.slice(0, at).replace(/ $/, ''), href: line.slice(at + 1).trim() };
    });
const formatLinks = (links: MenuLink[]) =>
  links.map(({ text, href }) => `${text.replace(/[|\n]/g, ' ')} | ${href}`).join('\n');

export function LinksField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const { options } = usePageOptions();
  const links = parseLinks(value);
  const save = (next: MenuLink[]) => onChange(formatLinks(next));
  const update = (index: number, patch: Partial<MenuLink>) =>
    save(links.map((link, i) => (i === index ? { ...link, ...patch } : link)));
  const move = (index: number, by: -1 | 1) => {
    const next = [...links];
    const [link] = next.splice(index, 1);
    next.splice(index + by, 0, link);
    save(next);
    setOpen(null);
  };
  return (
    <Labelled label={label}>
      {() => (
        <>
          {links.length > 0 && (
            <ul className={styles.linkList}>
              {links.map((link, i) => (
                <li key={i} className={styles.linkItem}>
                  <div className={styles.linkHead}>
                    <button
                      type="button"
                      className={styles.linkOpen}
                      aria-expanded={open === i}
                      title="Editar item"
                      onClick={() => setOpen(open === i ? null : i)}
                    >
                      <span>{link.text.trim() || 'Item sem texto'}</span>
                      <small>
                        {options.find((page) => page.path === link.href)?.label ??
                          (link.href || 'Escolha o destino')}
                      </small>
                    </button>
                    <IconButton
                      icon={ArrowUp}
                      label={`Subir ${link.text}`}
                      isDisabled={i === 0}
                      onPress={() => move(i, -1)}
                    />
                    <IconButton
                      icon={ArrowDown}
                      label={`Descer ${link.text}`}
                      isDisabled={i === links.length - 1}
                      onPress={() => move(i, 1)}
                    />
                    <IconButton
                      icon={open === i ? ChevronUp : ChevronDown}
                      label={open === i ? `Fechar ${link.text}` : `Editar ${link.text}`}
                      onPress={() => setOpen(open === i ? null : i)}
                    />
                  </div>
                  {open === i && (
                    <div className={styles.linkBody}>
                      <LinkField
                        label="Leva para"
                        value={link.href}
                        onChange={(href, pageTitle) =>
                          update(i, {
                            href,
                            ...(pageTitle && !link.text.trim()
                              ? { text: pageTitle }
                              : {}),
                          })
                        }
                      />
                      <Field
                        label="Texto do item"
                        value={link.text}
                        onChange={(text) => update(i, { text })}
                      />
                      <div>
                        <Button
                          variant="ghost"
                          onPress={() => {
                            save(links.filter((_link, index) => index !== i));
                            setOpen(null);
                          }}
                        >
                          <Trash2 aria-hidden />
                          Remover item
                        </Button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          <div>
            <Button
              onPress={() => {
                save([...links, { text: '', href: '' }]);
                setOpen(links.length);
              }}
            >
              <Plus aria-hidden />
              Adicionar item
            </Button>
          </div>
        </>
      )}
    </Labelled>
  );
}

/* ------------------------------------------------------------------ fragmento */

export function FragmentField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const { itemId } = useParams({ strict: false }) as { itemId?: string };
  const fragments = useFragments();
  // um fragmento não entra nele mesmo
  const options = (fragments.data?.items ?? []).filter(
    (fragment) => fragment.id !== itemId,
  );
  const current = options.find((fragment) => fragment.code === value);
  // o código só aparece para separar dois fragmentos de mesmo nome
  const hintOf = ({ name, code, publishedVersion }: Fragment) =>
    [
      options.filter((other) => other.name === name).length > 1 && code,
      !publishedVersion && 'ainda não publicado',
    ]
      .filter(Boolean)
      .join(' · ') || undefined;
  const link = (href: string, text: string) => (
    <a className={styles.textLink} href={href} target="_blank" rel="noreferrer">
      {text}
    </a>
  );
  return (
    <PickerField
      label={label}
      value={current || fragments.isLoading ? value : ''}
      onChange={onChange}
      isLoading={fragments.isLoading}
      placeholder="Escolha um fragmento"
      emptyText="Nenhum fragmento com esse nome."
      options={options.map((fragment) => ({
        value: fragment.code,
        label: fragment.name,
        hint: hintOf(fragment),
      }))}
      description={
        current ? (
          link(`/editor/fragment/${current.id}`, 'Editar este fragmento em outra aba')
        ) : (
          <>
            {value && !fragments.isLoading
              ? 'O fragmento usado aqui não existe mais. Escolha outro ou crie um ' +
                'novo em '
              : 'Trecho reaproveitado em várias páginas. Crie novos em '}
            {link('/fragmentos', 'Fragmentos')}.
          </>
        )
      }
    />
  );
}

/* ------------------------------------------------------------------ imagem */

export function ImageField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Labelled label={label}>
      {() => (
        <>
          {value ? (
            <>
              <img className={styles.imagePreview} src={value} alt="Imagem escolhida" />
              <div className={styles.row}>
                <Button onPress={() => setOpen(true)}>Trocar</Button>
                <Button variant="ghost" onPress={() => onChange('')}>
                  Remover
                </Button>
              </div>
            </>
          ) : (
            <button
              type="button"
              className={styles.imageEmpty}
              onClick={() => setOpen(true)}
            >
              <ImagePlus size={24} strokeWidth={1.5} aria-hidden />
              Escolher imagem
            </button>
          )}
          {open && (
            <MediaDialog
              value={value}
              onClose={() => setOpen(false)}
              onPick={(url) => {
                onChange(url);
                setOpen(false);
              }}
            />
          )}
        </>
      )}
    </Labelled>
  );
}

function MediaDialog({
  value,
  onClose,
  onPick,
}: {
  value: string;
  onClose: () => void;
  onPick: (url: string) => void;
}) {
  const assets = useAssets();
  const upload = useUpload();
  const [query, setQuery] = useState('');
  const [address, setAddress] = useState('');
  const images = (assets.data?.items ?? []).filter((asset) => asset.kind === 'IMAGE');
  const found = images.filter((asset) =>
    plain(asset.originalFilename).includes(plain(query.trim())),
  );
  const send = async (file: File) => {
    const assetId = await upload.mutateAsync(file);
    const sent = (await assets.refetch()).data?.items.find(
      (asset) => asset.id === assetId,
    );
    if (sent) onPick(sent.url);
  };
  return (
    <FormDialog title="Escolher imagem" onClose={onClose} wide>
      <div className={styles.rowEnd}>
        <div style={{ flex: '1 1 200px' }}>
          <Field
            label="Buscar pelo nome"
            type="search"
            value={query}
            onChange={setQuery}
          />
        </div>
        <label className={styles.button.primary}>
          {upload.isPending ? 'Enviando…' : 'Enviar do computador'}
          <input
            type="file"
            accept="image/*"
            className={styles.fileInput}
            disabled={upload.isPending}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file)
                send(file).catch(() => {
                  /* o erro aparece abaixo */
                });
              event.target.value = '';
            }}
          />
        </label>
      </div>
      <ErrorBox error={upload.error ?? assets.error} />
      <div className={styles.gallery} aria-busy={assets.isLoading}>
        {assets.isLoading ? (
          <p role="status">Carregando imagens…</p>
        ) : (
          found.length === 0 && (
            <p className={styles.muted}>
              {images.length
                ? `Nenhuma imagem com “${query}”.`
                : 'Nenhuma imagem ainda. Envie a primeira do seu computador.'}
            </p>
          )
        )}
        {found.map((asset) => (
          <button
            key={asset.id}
            type="button"
            className={styles.galleryItem}
            aria-pressed={asset.url === value}
            title={asset.originalFilename}
            onClick={() => onPick(asset.url)}
          >
            <img src={asset.url} alt="" loading="lazy" />
            <span>{asset.originalFilename}</span>
          </button>
        ))}
      </div>
      <MoreOptions label="Usar uma imagem de outro site">
        <div className={styles.rowEnd}>
          <div style={{ flex: '1 1 200px' }}>
            <Field
              label="Endereço da imagem"
              type="url"
              value={address}
              onChange={setAddress}
              placeholder="https://"
            />
          </div>
          <Button
            isDisabled={!/^(https?:\/\/|\/)\S+/.test(address.trim())}
            onPress={() => onPick(address.trim())}
          >
            Usar
          </Button>
        </div>
      </MoreOptions>
      <div>
        <Button variant="ghost" onPress={onClose}>
          Cancelar
        </Button>
      </div>
    </FormDialog>
  );
}

/*
 * ------------------------------------------------------------------ endereço da página
 */

/** Divide "/cursos/ead" em pasta ("/cursos") e final ("ead"). */
export const splitPath = (path: string) => {
  const at = path.lastIndexOf('/');
  return { parent: path.slice(0, Math.max(at, 0)), leaf: path.slice(at + 1) };
};
const cleanLeaf = (typed: string) =>
  plain(typed)
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9:_/-]/g, '')
    .replace(/^\/+/, '');

/**
 * Endereço de uma página: onde ela fica (lista) e o final, já sem acentos nem espaços.
 */
export function AddressField({
  parent,
  leaf,
  onParent,
  onLeaf,
  exclude,
  description,
}: {
  parent: string;
  leaf: string;
  onParent: (parent: string) => void;
  onLeaf: (leaf: string) => void;
  exclude?: string;
  description?: string;
}) {
  const { options, isLoading } = usePageOptions();
  const parents = options
    .filter(
      (page) =>
        page.path !== '/' &&
        page.path !== exclude &&
        !page.path.startsWith(`${exclude}/`),
    )
    .map((page) => ({ value: page.path, label: page.label, hint: page.path }));
  if (parent && !parents.some((option) => option.value === parent))
    parents.push({ value: parent, label: parent, hint: parent });
  return (
    <>
      <PickerField
        label="Fica dentro de"
        value={parent}
        onChange={(next) => onParent(next)}
        isLoading={isLoading}
        options={[
          { value: '', label: 'Nenhuma: endereço próprio', hint: '' },
          ...parents,
        ]}
        placeholder="Nenhuma: endereço próprio"
      />
      <Field
        label="Final do endereço"
        prefix="/"
        value={leaf}
        onChange={(typed) => onLeaf(cleanLeaf(typed))}
        description={
          <>
            {leaf ? (
              <>
                A página abre em{' '}
                <strong>
                  {siteUrl().replace(/^https?:\/\//, '')}
                  {parent}/{leaf}
                </strong>
              </>
            ) : (
              'Preenchido a partir do título.'
            )}
            {description && `. ${description}`}
          </>
        }
      />
    </>
  );
}

/**
 * Um caminho do site escolhido entre as páginas, ou digitado (a página pode ainda não
 * existir).
 */
export function PathField({
  label,
  value,
  onChange,
  description,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  description?: string;
}) {
  const { options, isLoading } = usePageOptions();
  return (
    <PickerField
      label={label}
      value={value}
      onChange={(path) => onChange(toPath(path))}
      isLoading={isLoading}
      description={description}
      customLabel={(typed) => `Usar ${toPath(typed)}`}
      options={options.map((page) => ({
        value: page.path,
        label: page.path,
        hint: page.label === page.path ? undefined : page.label,
      }))}
    />
  );
}

/** Vários caminhos do site, escolhidos entre as páginas ou digitados. */
export function PathsField({
  label,
  value,
  onChange,
  description,
}: {
  label: string;
  value: string[];
  onChange: (value: string[]) => void;
  description?: string;
}) {
  const { options } = usePageOptions();
  return (
    <TagsField
      label={label}
      value={value}
      onChange={onChange}
      description={description}
      placeholder="Adicionar página"
      normalize={toPath}
      options={options
        .filter((page) => page.path !== '/')
        .map((page) => ({ value: page.path, label: page.label, hint: page.hint }))}
    />
  );
}
