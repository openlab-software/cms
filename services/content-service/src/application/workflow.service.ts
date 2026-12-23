import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
import { newId } from '@cms/service-kit';
import { DB, schema, type ContentDb } from '../infrastructure/db.js';
import type { TreeKind } from './kinds.js';

const { workflow, workflowStep } = schema;

export interface WorkflowConfig {
  kind: TreeKind;
  requireApproval: boolean;
  allowSelfApproval: boolean;
  approvers: string[];
}

/**
 * Regras de aprovação por site e tipo de conteúdo. Sem registro = publicação direta (comportamento do MVP).
 * MVP sem autenticação: aprovadores são nomes livres (o mesmo texto enviado em X-CMS-Actor);
 * com login, viram usuários ou papéis sem mudar o fluxo.
 */
@Injectable()
export class WorkflowService {
  constructor(@Inject(DB) private readonly db: ContentDb) {}

  async get(siteId: string, kind: TreeKind): Promise<WorkflowConfig> {
    const [w] = await this.db.select().from(workflow)
      .where(and(eq(workflow.siteId, siteId), eq(workflow.contentKind, kind))).orderBy(asc(workflow.priority)).limit(1);
    if (!w) return { kind, requireApproval: false, allowSelfApproval: true, approvers: [] };
    const [step] = await this.db.select().from(workflowStep).where(eq(workflowStep.workflowId, w.id)).orderBy(asc(workflowStep.stepOrder)).limit(1);
    return { kind, requireApproval: !!step, allowSelfApproval: w.allowSelfApproval, approvers: step?.approvers ?? [] };
  }

  async upsert(siteId: string, cfg: WorkflowConfig, actor?: string) {
    await this.db.transaction(async (tx) => {
      const rows = await tx.select({ id: workflow.id }).from(workflow).where(and(eq(workflow.siteId, siteId), eq(workflow.contentKind, cfg.kind)));
      for (const r of rows) await tx.delete(workflow).where(eq(workflow.id, r.id));
      if (!cfg.requireApproval) return;
      const id = newId();
      await tx.insert(workflow).values({
        id, siteId, name: `Aprovação de ${cfg.kind}`, contentKind: cfg.kind, allowSelfApproval: cfg.allowSelfApproval, createdBy: actor, updatedBy: actor,
      });
      await tx.insert(workflowStep).values({
        workflowId: id, stepOrder: 1, name: 'Aprovação', approvers: cfg.approvers.map((a) => a.trim()).filter(Boolean), requiredApprovals: 1,
      });
    });
    return this.get(siteId, cfg.kind);
  }
}
