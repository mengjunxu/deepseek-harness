/** Canonical SDK inputs and predecessor observations for preview, dispatch and recovery. */
import { createHash } from 'node:crypto'
import { REFERENCE_WARNING, retainSessionConversation } from '@deepseek-ai/dsh-session-reference'
import type { TaskRecord } from './domain.ts'
import type { SavedTaskRun, TaskDelivery, TaskReview } from './execution-domain.ts'
import { nextMilestone, runCriteria } from './milestones.ts'
import type { readPriorRunHistory } from './session-recovery.ts'
import type { TaskRunCheckpoint, TaskRunHistoryExcerpt, TaskRunId, TaskRunInputPreview, TaskRunInputSnapshot,
  TaskRunPreviewRequest, TaskboardSdkRoute } from './types.ts'

/**
 * Select requirements and feedback from one observed task state.
 * @param record - task row with current requirements and review history.
 * @param lastReview - saved decision referenced by the task row.
 * @returns the portion of the SDK input derived from task state.
 */
export function runRequirements(record: TaskRecord, lastReview: TaskReview | undefined): SavedTaskRun['input'] {
  const { task, activity } = record
  const { title, description, constraints, riskLevel, workflow } = task
  const milestone = workflow?.template === 'task.milestone.v1' ? nextMilestone(activity, task.revision) : undefined
  return { title, description: description.trim(), ...(constraints && { constraints }), ...(riskLevel && { riskLevel }),
    ...(workflow && { workflow }),
    ...(milestone && { milestone }), acceptance: runCriteria(task, milestone),
    reviewFeedback: lastReview?.verdict === 'return' ? lastReview.feedback : null }
}

/**
 * Identify the previously claimed Run and its delivery at the selected task state.
 * @param previous - previous Run selected by the operator.
 * @param delivery - most recent delivery recorded on the task.
 * @returns the predecessor point stored independently from the SDK input.
 */
export function precedingCheckpoint(previous: SavedTaskRun, delivery: TaskDelivery | undefined): TaskRunCheckpoint {
  return { runId: previous.admission.runId, sessionId: previous.admission.session.sessionId,
    revision: previous.taskRevision, receipt: previous.receipt, lastEvent: previous.lastEvent ?? null,
    delivery: delivery?.runId === previous.admission.runId
      ? { id: delivery.id, version: delivery.version, snapshot: delivery.snapshot } : null }
}

/**
 * Project SDK message fields in stable serialization order.
 * @param run - requirements and operator-selected context.
 * @returns immutable model-visible input, shared with receipt reconciliation.
 */
export function savedTaskInput(run: {
  input: SavedTaskRun['input']
  admission: Pick<SavedTaskRun['admission'], 'materials' | 'projectMemory' | 'previousHistory' | 'artifacts'>
}): TaskRunInputSnapshot {
  const { title, description, constraints, riskLevel, workflow, milestone, acceptance, reviewFeedback } = run.input
  const { materials, projectMemory, previousHistory, artifacts } = run.admission
  return { title, description, ...(constraints && { constraints }), ...(riskLevel && { riskLevel }),
    ...(workflow && { workflow }), ...(milestone && { milestone }), acceptance, reviewFeedback,
    ...(projectMemory && { projectMemory }), materials, ...(artifacts && { artifacts }), ...(previousHistory && { previousHistory }) }
}

/**
 * Fit optional history into the bytes left after the operator's explicit input.
 * @param input - complete new message before including history.
 * @param source - folded prefix bound to the previous Run's receipt.
 * @param runId - predecessor that supplied the recorded position.
 * @param maxBytes - cap for the complete new SDK message.
 * @returns the retained text, exact source position and omission facts.
 * @throws when the remaining budget cannot carry any history text.
 */
export function retainRunHistory(
  input: TaskRunInputSnapshot, source: Awaited<ReturnType<typeof readPriorRunHistory>>, runId: TaskRunId, maxBytes: number,
): TaskRunHistoryExcerpt {
  const fixed: TaskRunHistoryExcerpt = {
    notice: REFERENCE_WARNING, runId, sessionId: source.session.id, capturedThroughSeq: source.capturedThroughSeq,
    formatVersion: source.session.version, replaceGeneration: source.replaceGeneration,
    // Reserve the maximum decimal length of the two counts in the JSON envelope.
    omittedMessages: Number.MAX_SAFE_INTEGER, omittedBytes: Number.MAX_SAFE_INTEGER, conversation: [],
  }
  const overhead = Buffer.byteLength(JSON.stringify({ ...input, previousHistory: fixed })) - 2
  const retained = retainSessionConversation(source, maxBytes - overhead)
  if (!retained?.conversation.some(message => message.text !== '')) {
    throw new Error('previous Run history has no text that fits the input budget')
  }
  return { ...fixed, conversation: retained.conversation,
    omittedMessages: retained.stats.omittedMessages, omittedBytes: retained.stats.omittedBytes }
}

/**
 * Bind an allowed input to its exact serialized message and the observation used at consent.
 * @param owner - task identity and expected version.
 * @param mode - whether the SDK is opening a new Session or resuming an existing one.
 * @param route - selected SDK provider and model.
 * @param input - exact structured body of the SDK user message.
 * @param previousCheckpoint - saved predecessor shown to the operator.
 * @param maxBytes - maximum UTF-8 bytes for the complete user message.
 * @returns the preview, with a digest only when it fits.
 */
export function previewInput(
  owner: Pick<TaskRunPreviewRequest, 'projectId' | 'taskId' | 'expectedVersion'>, mode: 'fresh' | 'resume', route: TaskboardSdkRoute,
  input: TaskRunInputSnapshot, previousCheckpoint: TaskRunCheckpoint | null, maxBytes: number,
): TaskRunInputPreview {
  const { projectId, taskId, expectedVersion } = owner
  const body = JSON.stringify(input)
  const inputBytes = Buffer.byteLength(body)
  const point = previousCheckpoint && [
    previousCheckpoint.runId, previousCheckpoint.sessionId, previousCheckpoint.revision,
    previousCheckpoint.receipt, previousCheckpoint.lastEvent, previousCheckpoint.delivery ?? null,
  ]
  const confirmation = inputBytes <= maxBytes ? createHash('sha256')
    .update(JSON.stringify([projectId, taskId, expectedVersion, mode, route.provider, route.model, point, maxBytes, body]))
    .digest('hex') : null
  return { input: confirmation === null ? null : input, previousCheckpoint, inputBytes, maxBytes, confirmation }
}

/**
 * Compare the committed requirements and predecessor with the authorized SDK preview.
 * @param run - captured candidate or archived Run.
 * @returns whether the confirmed preview still identifies the candidate exactly.
 */
export function matchesInputConfirmation(run: SavedTaskRun): boolean {
  const { confirmedInput, session, model, mode, previousHistory } = run.admission
  const point = run.previousCheckpoint
  if (previousHistory && (!point?.receipt || previousHistory.runId !== point.runId
    || previousHistory.sessionId !== point.sessionId || previousHistory.capturedThroughSeq !== point.lastEvent?.seq)) return false
  if (!confirmedInput) return true
  return model !== undefined && previewInput(run.admission, mode, { provider: session.provider, model },
    savedTaskInput(run), point ?? null, confirmedInput.maxBytes).confirmation === confirmedInput.digest
}
