import { asc, eq, inArray } from 'drizzle-orm';
import { newId } from '@cms/service-kit';
import type { BlockLayout } from '@cms/layout-engine';
import {
  pickTranslatable,
  stableHash,
  walk,
  type BlockNode,
  type PageDocument,
} from '#domain/document.js';
import { schema, type ContentDb } from './db.js';

type Transaction = Parameters<Parameters<ContentDb['transaction']>[0]>[0] | ContentDb;
const { block, blockLayout, blockTranslation, blockTree } = schema;

/**
 * Lê a árvore normalizada (block, block_layout, block_translation) e monta o documento.
 */
export async function loadTree(
  db: Transaction,
  treeId: string,
): Promise<Pick<PageDocument, 'tree' | 'translations'>> {
  const rows = await db
    .select()
    .from(block)
    .where(eq(block.treeId, treeId))
    .orderBy(asc(block.sortKey));
  if (rows.length === 0) return { tree: [], translations: {} };
  const ids = rows.map((row) => row.id);
  const [layouts, translations] = await Promise.all([
    db.select().from(blockLayout).where(inArray(blockLayout.blockId, ids)),
    db.select().from(blockTranslation).where(inArray(blockTranslation.blockId, ids)),
  ]);
  const nodes = new Map<string, BlockNode>();
  for (const row of rows) {
    nodes.set(row.id, {
      id: row.id,
      type: row.blockTypeCode,
      name: row.name,
      props: (row.props ?? {}) as Record<string, unknown>,
      dataSourceId: row.dataSourceId,
      locked: row.isLocked,
      hidden: row.isHidden,
      slot: row.slotKey,
    });
  }
  for (const layout of layouts) {
    const node = nodes.get(layout.blockId)!;
    node.layout ??= {};
    node.layout[layout.breakpointCode] = {
      colStart: layout.colStart,
      colSpan: layout.colSpan,
      order: layout.displayOrder,
      visible: layout.isVisible,
      alignSelf: layout.alignSelf,
      justifySelf: layout.justifySelf,
    } satisfies BlockLayout;
  }
  const tree: BlockNode[] = [];
  for (const row of rows) {
    const node = nodes.get(row.id)!;
    if (row.parentBlockId && nodes.has(row.parentBlockId))
      (nodes.get(row.parentBlockId)!.children ??= []).push(node);
    else tree.push(node);
  }
  const translationsByLocale: PageDocument['translations'] = {};
  for (const translation of translations)
    (translationsByLocale[translation.locale] ??= {})[translation.blockId] =
      translation.props as Record<string, unknown>;
  return { tree, translations: translationsByLocale };
}

export async function createTree(
  db: Transaction,
  ownerKind: 'PAGE_VERSION' | 'TEMPLATE_VERSION' | 'FRAGMENT_VERSION',
): Promise<string> {
  const id = newId();
  await db.insert(blockTree).values({ id, ownerKind });
  return id;
}

/**
 * Regrava a árvore inteira (o rascunho é pequeno e o autosave manda o documento já
 * corrigido).
 * Traduções guardam só campos traduzíveis + o hash do texto original, para detectar
 * tradução desatualizada.
 */
export async function saveTree(
  db: Transaction,
  treeId: string,
  doc: Pick<PageDocument, 'tree' | 'translations'>,
  translatableByType: Map<string, Set<string>>,
) {
  await db.delete(block).where(eq(block.treeId, treeId));
  const blockRows: (typeof block.$inferInsert)[] = [];
  const layoutRows: (typeof blockLayout.$inferInsert)[] = [];
  const counters = new Map<string, number>();
  walk(doc.tree, (node, parent) => {
    const slot = node.slot ?? 'children';
    const key = `${parent?.id ?? ''}:${slot}`;
    const position = counters.get(key) ?? 0;
    counters.set(key, position + 1);
    blockRows.push({
      id: node.id,
      treeId,
      parentBlockId: parent?.id ?? null,
      slotKey: slot,
      sortKey: String(position).padStart(6, '0'),
      blockTypeCode: node.type,
      name: node.name ?? null,
      props: node.props ?? {},
      dataSourceId: node.dataSourceId ?? null,
      isLocked: !!node.locked,
      isHidden: !!node.hidden,
    });
    for (const [breakpoint, layout] of Object.entries(node.layout ?? {})) {
      layoutRows.push({
        blockId: node.id,
        breakpointCode: breakpoint,
        colStart: layout.colStart ?? null,
        colSpan: layout.colSpan ?? null,
        displayOrder: layout.order ?? null,
        isVisible: layout.visible ?? null,
        alignSelf: layout.alignSelf ?? null,
        justifySelf: layout.justifySelf ?? null,
      });
    }
  });
  if (blockRows.length) await db.insert(block).values(blockRows);
  if (layoutRows.length) await db.insert(blockLayout).values(layoutRows);

  const byId = new Map(blockRows.map((blockRow) => [blockRow.id!, blockRow]));
  const trRows: (typeof blockTranslation.$inferInsert)[] = [];
  for (const [locale, translationsByBlock] of Object.entries(doc.translations ?? {})) {
    for (const [blockId, props] of Object.entries(translationsByBlock ?? {})) {
      const storedBlock = byId.get(blockId);
      // bloco removido: tradução descartada
      if (!storedBlock || !props || Object.keys(props).length === 0) continue;
      const fields =
        translatableByType.get(storedBlock.blockTypeCode) ?? new Set<string>();
      const source = pickTranslatable(
        storedBlock.props as Record<string, unknown>,
        fields,
      );
      trRows.push({
        blockId,
        locale,
        props: pickTranslatable(props, fields),
        sourceHash: stableHash(source),
      });
    }
  }
  if (trRows.length) await db.insert(blockTranslation).values(trRows);
}

/**
 * Cópia da árvore com IDs novos (nova versão). Retorna o mapa id antigo → novo, usado
 * pelas traduções.
 */
export function cloneWithNewIds(doc: Pick<PageDocument, 'tree' | 'translations'>) {
  const map = new Map<string, string>();
  const clone = (nodes: BlockNode[]): BlockNode[] =>
    nodes.map((node) => {
      const id = newId();
      map.set(node.id, id);
      return {
        ...node,
        id,
        props: structuredClone(node.props),
        layout: node.layout && structuredClone(node.layout),
        children: node.children && clone(node.children),
      };
    });
  const tree = clone(doc.tree);
  const translations: PageDocument['translations'] = {};
  for (const [locale, translationsByBlock] of Object.entries(doc.translations ?? {})) {
    translations[locale] = Object.fromEntries(
      Object.entries(translationsByBlock)
        .filter(([id]) => map.has(id))
        .map(([id, translated]) => [map.get(id)!, translated]),
    );
  }
  return { tree, translations, idMap: map };
}
