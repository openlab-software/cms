import { asc, eq, inArray } from 'drizzle-orm';
import { newId } from '@cms/service-kit';
import type { BlockLayout } from '@cms/layout-engine';
import { pickTranslatable, stableHash, walk, type BlockNode, type PageDocument } from '../domain/document.js';
import { schema, type ContentDb } from './db.js';

type Tx = Parameters<Parameters<ContentDb['transaction']>[0]>[0] | ContentDb;
const { block, blockLayout, blockTranslation, blockTree } = schema;

/** Lê a árvore normalizada (block, block_layout, block_translation) e monta o documento. */
export async function loadTree(db: Tx, treeId: string): Promise<Pick<PageDocument, 'tree' | 'translations'>> {
  const rows = await db.select().from(block).where(eq(block.treeId, treeId)).orderBy(asc(block.sortKey));
  if (rows.length === 0) return { tree: [], translations: {} };
  const ids = rows.map((r) => r.id);
  const [layouts, translations] = await Promise.all([
    db.select().from(blockLayout).where(inArray(blockLayout.blockId, ids)),
    db.select().from(blockTranslation).where(inArray(blockTranslation.blockId, ids)),
  ]);
  const nodes = new Map<string, BlockNode>();
  for (const r of rows) {
    nodes.set(r.id, {
      id: r.id, type: r.blockTypeCode, name: r.name, props: (r.props ?? {}) as Record<string, unknown>,
      dataSourceId: r.dataSourceId, locked: r.isLocked, hidden: r.isHidden, slot: r.slotKey,
    });
  }
  for (const l of layouts) {
    const n = nodes.get(l.blockId)!;
    n.layout ??= {};
    n.layout[l.breakpointCode] = {
      colStart: l.colStart, colSpan: l.colSpan, order: l.displayOrder, visible: l.isVisible,
      alignSelf: l.alignSelf, justifySelf: l.justifySelf,
    } satisfies BlockLayout;
  }
  const tree: BlockNode[] = [];
  for (const r of rows) {
    const n = nodes.get(r.id)!;
    if (r.parentBlockId && nodes.has(r.parentBlockId)) (nodes.get(r.parentBlockId)!.children ??= []).push(n);
    else tree.push(n);
  }
  const tr: PageDocument['translations'] = {};
  for (const t of translations) (tr[t.locale] ??= {})[t.blockId] = t.props as Record<string, unknown>;
  return { tree, translations: tr };
}

export async function createTree(db: Tx, ownerKind: 'PAGE_VERSION' | 'TEMPLATE_VERSION' | 'FRAGMENT_VERSION'): Promise<string> {
  const id = newId();
  await db.insert(blockTree).values({ id, ownerKind });
  return id;
}

/**
 * Regrava a árvore inteira (MVP: o rascunho é pequeno e o autosave manda o documento já corrigido).
 * Traduções guardam só campos traduzíveis + o hash do texto original, para detectar tradução desatualizada.
 */
export async function saveTree(
  db: Tx, treeId: string, doc: Pick<PageDocument, 'tree' | 'translations'>,
  translatableByType: Map<string, Set<string>>,
) {
  await db.delete(block).where(eq(block.treeId, treeId));
  const blockRows: (typeof block.$inferInsert)[] = [];
  const layoutRows: (typeof blockLayout.$inferInsert)[] = [];
  const counters = new Map<string, number>();
  walk(doc.tree, (n, parent) => {
    const slot = n.slot ?? 'children';
    const key = `${parent?.id ?? ''}:${slot}`;
    const idx = counters.get(key) ?? 0;
    counters.set(key, idx + 1);
    blockRows.push({
      id: n.id, treeId, parentBlockId: parent?.id ?? null, slotKey: slot, sortKey: String(idx).padStart(6, '0'),
      blockTypeCode: n.type, name: n.name ?? null, props: n.props ?? {}, dataSourceId: n.dataSourceId ?? null,
      isLocked: !!n.locked, isHidden: !!n.hidden,
    });
    for (const [bp, l] of Object.entries(n.layout ?? {})) {
      layoutRows.push({
        blockId: n.id, breakpointCode: bp, colStart: l.colStart ?? null, colSpan: l.colSpan ?? null,
        displayOrder: l.order ?? null, isVisible: l.visible ?? null, alignSelf: l.alignSelf ?? null, justifySelf: l.justifySelf ?? null,
      });
    }
  });
  if (blockRows.length) await db.insert(block).values(blockRows);
  if (layoutRows.length) await db.insert(blockLayout).values(layoutRows);

  const byId = new Map(blockRows.map((b) => [b.id!, b]));
  const trRows: (typeof blockTranslation.$inferInsert)[] = [];
  for (const [locale, perBlock] of Object.entries(doc.translations ?? {})) {
    for (const [blockId, props] of Object.entries(perBlock ?? {})) {
      const b = byId.get(blockId);
      if (!b || !props || Object.keys(props).length === 0) continue; // bloco removido: tradução descartada
      const fields = translatableByType.get(b.blockTypeCode) ?? new Set<string>();
      const source = pickTranslatable(b.props as Record<string, unknown>, fields);
      trRows.push({ blockId, locale, props: pickTranslatable(props, fields), sourceHash: stableHash(source) });
    }
  }
  if (trRows.length) await db.insert(blockTranslation).values(trRows);
}

/** Cópia da árvore com IDs novos (nova versão). Retorna o mapa id antigo → novo, usado pelas traduções. */
export function cloneWithNewIds(doc: Pick<PageDocument, 'tree' | 'translations'>) {
  const map = new Map<string, string>();
  const clone = (nodes: BlockNode[]): BlockNode[] => nodes.map((n) => {
    const id = newId();
    map.set(n.id, id);
    return { ...n, id, props: structuredClone(n.props), layout: n.layout && structuredClone(n.layout), children: n.children && clone(n.children) };
  });
  const tree = clone(doc.tree);
  const translations: PageDocument['translations'] = {};
  for (const [loc, per] of Object.entries(doc.translations ?? {})) {
    translations[loc] = Object.fromEntries(Object.entries(per).filter(([id]) => map.has(id)).map(([id, p]) => [map.get(id)!, p]));
  }
  return { tree, translations, idMap: map };
}
