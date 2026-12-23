import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { invalid } from '@cms/service-kit';
import { translatableFields } from '#domain/document.js';
import { DB, schema, type ContentDb } from '#infrastructure/db.js';

const { blockType, blockTypeSiteConfig, block } = schema;
export type BlockTypeRow = typeof blockType.$inferSelect;

@Injectable()
export class BlockTypesService {
  private cache?: { at: number; rows: BlockTypeRow[] };
  constructor(@Inject(DB) private readonly db: ContentDb) {}

  async all(): Promise<BlockTypeRow[]> {
    if (this.cache && Date.now() - this.cache.at < 5_000) return this.cache.rows;
    const rows = await this.db.select().from(blockType);
    this.cache = { at: Date.now(), rows };
    return rows;
  }

  async translatableByType(): Promise<Map<string, Set<string>>> {
    return new Map(
      (await this.all()).map((blockType) => [
        blockType.code,
        translatableFields(blockType.propsSchema),
      ]),
    );
  }

  async listForSite(siteId: string) {
    const [types, siteConfigs] = await Promise.all([
      this.all(),
      siteId
        ? this.db
            .select()
            .from(blockTypeSiteConfig)
            .where(eq(blockTypeSiteConfig.siteId, siteId))
        : Promise.resolve([]),
    ]);
    const bySite = new Map(
      siteConfigs.map((siteConfig) => [siteConfig.blockTypeCode, siteConfig]),
    );
    return types.map((blockType) => ({
      ...blockType,
      enabledForSite:
        blockType.isEnabled && (bySite.get(blockType.code)?.isEnabled ?? true),
    }));
  }

  /**
   * Registro feito pelo plugin-service ao instalar um plugin (idempotente por código).
   */
  async register(
    input: Omit<BlockTypeRow, 'isEnabled' | 'schemaVersion'> & { schemaVersion?: number },
  ) {
    if (!/^[A-Z][A-Z0-9_]*$/.test(input.code))
      throw invalid('Código de bloco deve ser MAIÚSCULO_COM_UNDERLINE');
    const values = { ...input, schemaVersion: input.schemaVersion || 1, isEnabled: true };
    await this.db
      .insert(blockType)
      .values(values)
      .onConflictDoUpdate({ target: blockType.code, set: values });
    this.cache = undefined;
    return values;
  }

  /**
   * Se o bloco estiver em uso, apenas desabilita (as páginas publicadas continuam
   * íntegras).
   */
  async unregister(code: string) {
    const [used] = await this.db
      .select({ id: block.id })
      .from(block)
      .where(eq(block.blockTypeCode, code))
      .limit(1);
    if (used)
      await this.db
        .update(blockType)
        .set({ isEnabled: false })
        .where(eq(blockType.code, code));
    else {
      await this.db
        .delete(blockTypeSiteConfig)
        .where(eq(blockTypeSiteConfig.blockTypeCode, code));
      await this.db.delete(blockType).where(and(eq(blockType.code, code)));
    }
    this.cache = undefined;
  }
}
