import type { BlockNode, JsonSchema } from '@/lib/api';
import type { TextTarget } from './store';

/*
 * Liga o texto que aparece no canvas ao campo de onde ele vem, para editar no lugar. Os
 * componentes dos blocos não marcam os seus textos: o campo é achado pelo conteúdo, e
 * textos iguais no mesmo bloco, pela ordem em que aparecem.
 */
export type TextPath = TextTarget['path'];
export interface BlockText {
  path: TextPath;
  value: string;
  isMultiline: boolean;
}

/** Textos livres do bloco. Endereços, imagens, ícones e opções têm campo próprio. */
export function textsOf(
  schema: JsonSchema | undefined,
  value: unknown,
  path: TextPath = [],
): BlockText[] {
  if (!schema) return [];
  if (schema.type === 'array' && schema.items && Array.isArray(value))
    return value.flatMap((item, i) => textsOf(schema.items, item, [...path, i]));
  if (schema.properties) {
    const properties = (value ?? {}) as Record<string, unknown>;
    return Object.entries(schema.properties).flatMap(([key, property]) =>
      textsOf(property, properties[key], [...path, key]),
    );
  }
  const widget = schema['x-ui']?.widget;
  if (schema.type !== 'string' || schema.enum || (widget && widget !== 'long-text'))
    return [];
  return [
    {
      path,
      value: typeof value === 'string' ? value : '',
      isMultiline: schema.format === 'textarea' || widget === 'long-text',
    },
  ];
}

/** Parágrafos e itens de lista separam linhas: só as letras contam. */
const letters = (text: string | null) => (text ?? '').replace(/\s+/g, '');
const samePath = (left: TextPath, right: TextPath) => left.join('.') === right.join('.');

/** Menores elementos do próprio bloco com exatamente este texto. */
function elementsWith(block: HTMLElement, value: string) {
  const wanted = letters(value);
  if (!wanted) return [];
  const matches = [...block.querySelectorAll<HTMLElement>('*')].filter(
    (element) =>
      element.closest('[data-editor-block]') === block &&
      !element.closest('[data-editor-chrome]') &&
      letters(element.textContent) === wanted,
  );
  return matches.filter(
    (element) => !matches.some((other) => other !== element && element.contains(other)),
  );
}

export function elementOf(block: HTMLElement, texts: BlockText[], path: TextPath) {
  const text = texts.find((candidate) => samePath(candidate.path, path));
  if (!text) return undefined;
  const twins = texts.filter(({ value }) => letters(value) === letters(text.value));
  return elementsWith(block, text.value)[twins.indexOf(text)];
}

/** O campo do texto clicado. */
export function textAt(block: HTMLElement, texts: BlockText[], target: Element) {
  return texts.find((text) => {
    const element = elementOf(block, texts, text.path);
    return !!element && (element.contains(target) || target.contains(element));
  });
}

export function writeText(node: BlockNode, path: TextPath, value: string) {
  let holder = node.props as Record<string | number, unknown>;
  for (const key of path.slice(0, -1))
    holder = holder[key] as Record<string | number, unknown>;
  holder[path.at(-1)!] = value;
}

export const blockElement = (id: string) =>
  document.querySelector<HTMLElement>(`[data-canvas] [data-b="${CSS.escape(id)}"]`);
