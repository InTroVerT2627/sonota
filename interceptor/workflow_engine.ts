/**
 * interceptor/workflow_engine.ts
 *
 * Workflow Context Engine for Mock-Grid V2.0.
 * Tracks multi-agent workflow IDs, steps, session sequences, parent steps,
 * and histories to avoid cross-talk matching between different workflow chains.
 */

import { logWorkflowStep } from "./store";
import { createLogger } from "../shared/logger";

const logger = createLogger("workflow-engine");

export interface WorkflowContext {
  workflowId: string;
  agentName: string;
  sessionId: string;
  stepNumber: number;
  parentStep?: string;
  childStep?: string;
  previousRequestUrl?: string;
  previousMatchId?: string;
}

const activeWorkflows = new Map<string, WorkflowContext>();

/**
 * Registers/updates active workflow context state.
 */
export function trackWorkflowContext(
  workflowId: string,
  context: Partial<WorkflowContext>
): WorkflowContext {
  const current = activeWorkflows.get(workflowId) || {
    workflowId,
    agentName: "Agent-Default",
    sessionId: "default",
    stepNumber: 0
  };
  
  const updated = {
    ...current,
    ...context
  };

  activeWorkflows.set(workflowId, updated);
  
  logger.debug(`Workflow ${workflowId} step incremented to ${updated.stepNumber} for ${updated.agentName}`);
  return updated;
}

/**
 * Persists a workflow step execution to the database logs.
 */
export function saveWorkflowExecutionStep(
  context: WorkflowContext,
  url: string,
  method: string,
  body: string | null,
  matchId: string | null
): void {
  logWorkflowStep(
    context.workflowId,
    context.agentName,
    context.sessionId,
    context.stepNumber,
    url,
    method,
    body,
    matchId
  );
}

/**
 * Retrieves the match suitability bonus/penalty score.
 * If the workflow steps and contexts are identical, returns a positive weight.
 */
export function getWorkflowContextScore(
  incomingWorkflowId: string | undefined | null,
  candidateWorkflowId: string | undefined | null,
  incomingStep: number,
  candidateStep: number
): number {
  if (!incomingWorkflowId || !candidateWorkflowId) {
    return 0.5; // neutral score if workflow context is missing
  }

  if (incomingWorkflowId === candidateWorkflowId) {
    // Same workflow
    if (incomingStep === candidateStep) {
      return 1.0; // perfect workflow and step alignment
    }
    return 0.7; // same workflow, but different step index
  }

  // Different workflows: check step index similarity
  if (incomingStep === candidateStep) {
    return 0.4;
  }
  return 0.0;
}
