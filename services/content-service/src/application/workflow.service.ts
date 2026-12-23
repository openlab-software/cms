import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
import { newId } from '@cms/service-kit';
import { DB, schema, type ContentDb } from '#infrastructure/db.js';
import type { VersionedKind } from './kinds.js';

const { workflow, workflowStep } = schema;

export interface WorkflowConfig {
  kind: VersionedKind;
  requireApproval: boolean;
  allowSelfApproval: boolean;
  approvers: string[];
}

/**
 * Regras de aprovação por site e tipo de conteúdo. Sem registro = publicação direta
 * (comportamento padrão).
 * Ainda sem autenticação: aprovadores são nomes livres (o mesmo texto enviado em
 * X-CMS-Actor); com login, viram usuários ou papéis sem mudar o fluxo.
 */
@Injectable()
export class WorkflowService {
  constructor(@Inject(DB) private readonly db: ContentDb) {}

  async get(siteId: string, kind: VersionedKind): Promise<WorkflowConfig> {
    const [workflowRow] = await this.db
      .select()
      .from(workflow)
      .where(and(eq(workflow.siteId, siteId), eq(workflow.contentKind, kind)))
      .orderBy(asc(workflow.priority))
      .limit(1);
    if (!workflowRow)
      return { kind, requireApproval: false, allowSelfApproval: true, approvers: [] };
    const [step] = await this.db
      .select()
      .from(workflowStep)
      .where(eq(workflowStep.workflowId, workflowRow.id))
      .orderBy(asc(workflowStep.stepOrder))
      .limit(1);
    return {
      kind,
      requireApproval: !!step,
      allowSelfApproval: workflowRow.allowSelfApproval,
      approvers: step?.approvers ?? [],
    };
  }

  async upsert(siteId: string, config: WorkflowConfig, actor?: string) {
    await this.db.transaction(async (transaction) => {
      const rows = await transaction
        .select({ id: workflow.id })
        .from(workflow)
        .where(and(eq(workflow.siteId, siteId), eq(workflow.contentKind, config.kind)));
      for (const row of rows)
        await transaction.delete(workflow).where(eq(workflow.id, row.id));
      if (!config.requireApproval) return;
      const id = newId();
      await transaction.insert(workflow).values({
        id,
        siteId,
        name: `Aprovação de ${config.kind}`,
        contentKind: config.kind,
        allowSelfApproval: config.allowSelfApproval,
        createdBy: actor,
        updatedBy: actor,
      });
      await transaction.insert(workflowStep).values({
        workflowId: id,
        stepOrder: 1,
        name: 'Aprovação',
        approvers: config.approvers.map((approver) => approver.trim()).filter(Boolean),
        requiredApprovals: 1,
      });
    });
    return this.get(siteId, config.kind);
  }
}
