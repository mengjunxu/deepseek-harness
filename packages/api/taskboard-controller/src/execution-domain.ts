/** Durable execution references and human review records owned by the Taskboard Host. */
import { SessionSeq, type SessionId } from '@deepseek-ai/dsh-session'
import { z } from 'zod'
import { nativeTokenTotals, type NativeTokenUsage } from '@deepseek-ai/dsh-subagent'
import { projectScript, riskLevel, workflow } from './member-board.ts'
import { brandString } from '@deepseek-ai/dsh-brand'
import type { CommandId, DeliveryArtifactReference, DeliveryCodeSnapshot, DeliveryFile, DeliveryId, DeliveryReference, ModelReviewAttempt,
  ProjectId, TaskId, TaskInteractionId,
  TaskRunAuthorization, TaskRunSummary, TaskRunId, ValidationResult } from './types.ts'

export type { TaskRunId, DeliveryId } from './types.ts'

const text = z.string().trim().min(1)
const runId = z.uuid().transform(brandString<TaskRunId>)
const projectId = z.uuid().transform(brandString<ProjectId>)
const taskId = z.uuid().transform(brandString<TaskId>)
const commandId = z.uuid().transform(brandString<CommandId>)
const deliveryId = z.uuid().transform(brandString<DeliveryId>)
const positive = z.number().int().positive()
const digest = z.string().regex(/^[a-f0-9]{64}$/)
const sealedDelivery = z.strictObject({ projectId, taskId, deliveryId, version: positive, snapshot: digest })
/** Select one file or deterministic check from an exact sealed Delivery. */
export const deliveryArtifactReference = z.discriminatedUnion('kind', [
  sealedDelivery.extend({ kind: z.literal('file'), path: z.string().min(1) }),
  sealedDelivery.extend({ kind: z.literal('validation'), check: z.enum(['git-diff-check', 'npm-test', 'npm-build', 'project-script']) }),
])

/** Distinct references explicitly selected as SDK input. */
export const selectedArtifacts = z.array(deliveryArtifactReference).min(1)
  .refine(items => new Set(items.map(item => JSON.stringify(item))).size === items.length, 'duplicate delivery artifact')

const identity = z.strictObject({
  provider: text, sessionId: text.transform(brandString<SessionId>), home: text, workspace: text, compatibility: text,
})
/** Material explicitly supplied by the operator for one Run. */
export const selectedMaterial = z.strictObject({ reference: text, text: z.string() })
/** Bounded operator-written context for a project. An empty value clears it. */
export const projectMemoryText = z.string().trim()
  .refine(value => Buffer.byteLength(value) <= 4096, 'project memory must be at most 4096 UTF-8 bytes')
/** Exact revision used by a project editor or a confirmed Run. */
export const projectMemoryRecord = z.strictObject({ revision: z.int().positive(), text: projectMemoryText })
const previousHistoryRecord = z.strictObject({
  notice: text, runId, sessionId: identity.shape.sessionId,
  capturedThroughSeq: z.int().nonnegative().transform(SessionSeq),
  formatVersion: z.int().nonnegative(), replaceGeneration: z.int().nonnegative(),
  omittedMessages: z.int().nonnegative(), omittedBytes: z.int().nonnegative(),
  conversation: z.array(z.strictObject({ role: z.enum(['user', 'assistant']), text: z.string() })).min(1),
})
const workspace = z.strictObject({ directory: text, branch: text.nullable(), baseline: text.nullable() })
/** Filesystem observations shown to and confirmed by the operator. */
export const workspaceInspection = z.strictObject({
  directory: text, repository: text.nullable(), branch: text.nullable(), head: text.nullable(),
  dirty: z.boolean().nullable(), fingerprint: digest.nullable(),
})
const existingWorkspacePlan = workspace.extend({
  mode: z.enum(['original', 'continue']), source: text, checkout: z.null(), confirmation: workspaceInspection,
}).refine(plan => plan.source === plan.directory && plan.confirmation.directory === plan.directory
  && plan.confirmation.branch === plan.branch && plan.confirmation.head === plan.baseline,
{ message: 'workspace confirmation does not match the selected directory, branch and baseline' })

/** File and Git facts needed to materialize the directory after the queue is reopened. */
export const workspacePlanRecord = z.discriminatedUnion('mode', [
  workspace.extend({ mode: z.literal('isolated'), source: text, checkout: text, branch: text, baseline: text, confirmation: z.null() }),
  existingWorkspacePlan,
])

/**
 * Compare the workspace identity selected by the operator and stored in the admission.
 * @param observed - directory facts in a Host plan.
 * @param expected - workspace bound to the Run.
 * @returns whether the directory, branch and baseline all match.
 */
export function matchesWorkspace(observed: z.output<typeof workspace>, expected: z.output<typeof workspace>): boolean {
  return observed.directory === expected.directory && observed.branch === expected.branch && observed.baseline === expected.baseline
}

/** Server-resolved admission after the operator has confirmed the directory and material selection. */
export const admission = z.strictObject({
  runId, projectId, taskId, commandId, expectedVersion: positive, previousRun: runId.nullable(),
  mode: z.enum(['fresh', 'resume']), session: identity, workspace, configurationRef: text, model: text.optional(),
  materials: z.array(selectedMaterial),
  artifacts: selectedArtifacts.optional(),
  projectMemory: projectMemoryRecord.optional(),
  confirmedInput: z.strictObject({ digest, maxBytes: positive }).optional(),
  previousHistory: previousHistoryRecord.optional(),
  projectScript: projectScript.optional(), sdkPatchDigest: digest.optional(), whenReady: z.literal(true).optional(),
  runtimeId: z.uuid(), feedback: z.array(text),
  authorization: z.strictObject({
    executor: z.enum(['dsh-sdk', 'codex', 'codely']),
    routeSelection: z.enum(['operator-confirmed', 'deployment-default']),
    persistNativeThread: z.literal(true).optional(),
    retainCodelyHistory: z.literal(true).optional(),
  }).optional(),
}).refine(record => !record.authorization?.persistNativeThread || record.authorization.executor === 'codex', 'thread retention requires Codex')
  .refine(record => !record.projectMemory || (record.projectMemory.text.length > 0 && !!record.authorization),
    'project memory requires a nonempty snapshot and Run authorization')
  .refine(record => !record.confirmedInput || (record.authorization?.executor === 'dsh-sdk' && record.model !== undefined),
    'input confirmation requires an SDK model route')
  .refine(record => !record.artifacts || !!record.confirmedInput, 'delivery artifacts require a confirmed SDK input')
  .refine(record => !record.previousHistory || (record.mode === 'fresh' && !!record.confirmedInput
    && record.previousRun === record.previousHistory.runId), 'previous history requires a confirmed fresh SDK Run')
  .refine(record => !record.authorization?.retainCodelyHistory || record.authorization.executor === 'codely', 'history retention requires Codely')
  .refine(record => !record.authorization || record.authorization.executor === 'dsh-sdk'
  || ((record.mode === 'fresh' || ((record.authorization.persistNativeThread || record.authorization.retainCodelyHistory) && record.previousRun !== null)) && record.model !== undefined && record.sdkPatchDigest !== undefined && record.authorization.routeSelection === 'operator-confirmed'),
  { message: 'native Run requires a confirmed route, SDK overlay digest and either a fresh session or retained native continuation' })
const binding = z.strictObject({ runId, projectId, taskId, runtimeId: z.uuid(), generation: positive })

/**
 * Check the Session, checkout and recorded SDK configuration of a continuation.
 * @param previous - preceding claimed Run's admission.
 * @param next - proposed or archived continuation.
 * @returns whether both records identify the same Session and checkout.
 */
export function continuesSession(previous: z.output<typeof admission>, next: z.output<typeof admission>): boolean {
  const executor = next.authorization?.executor ?? 'dsh-sdk'
  return executor === (previous.authorization?.executor ?? 'dsh-sdk')
    && (executor === 'dsh-sdk' || (executor === 'codex' && previous.authorization?.persistNativeThread === true && next.authorization?.persistNativeThread === true)
      || (executor === 'codely' && previous.authorization?.retainCodelyHistory === true && next.authorization?.retainCodelyHistory === true))
    && previous.session.sessionId === next.session.sessionId && previous.session.home === next.session.home
    && previous.session.provider === next.session.provider && previous.workspace.directory === next.session.workspace
    && previous.workspace.branch === next.workspace.branch
    && previous.configurationRef === next.configurationRef && previous.session.compatibility === next.session.compatibility
    && (previous.model === undefined || next.model === undefined || previous.model === next.model)
    && (previous.sdkPatchDigest === undefined || next.sdkPatchDigest === undefined || previous.sdkPatchDigest === next.sdkPatchDigest)
}

/** Run identities in the order in which the Host committed their start requests. */
export const queueRecord = z.array(runId)

const lease = binding.extend({ workspace: text })
/** Active directory leases and the greatest generation issued across all Runs. */
export const slotRecord = z.strictObject({ generation: positive, active: lease.nullable(), peers: z.array(lease).optional() })

/**
 * Read all leases, including single-slot records from earlier Hosts.
 * @param slots - saved execution slots.
 * @returns active owners in claim order.
 */
export function activeLeases(slots: z.output<typeof slotRecord> | undefined): z.output<typeof lease>[] {
  return slots?.active ? [slots.active, ...slots.peers ?? []] : []
}

/** Original interaction identity and terminal decision. */
export const interactionRecord = z.strictObject({
  requestId: text.transform(brandString<TaskInteractionId>),
  kind: z.enum(['approval', 'question']), state: z.enum(['pending', 'answered', 'withdrawn']), sessionId: text,
})

/** Run progress points to the original Session event without persisting its payload. */
export const runSessionEvent = z.object({
  seq: z.number().int().nonnegative().transform(SessionSeq),
  time: z.number().int().nonnegative(),
  type: text,
})

const verificationRecord = z.strictObject({
  criterion: text, status: z.enum(['passed', 'failed', 'not-run', 'not-applicable']), evidence: text,
})
const deliveryContent = z.strictObject({
  summary: text, changes: z.array(text), knownIssues: z.array(text), unfinished: z.array(text),
  verification: z.array(verificationRecord).min(1),
})

/** Evidence from the Agent, without a Host-owned snapshot or identifiers. */
export const deliverySubmission = deliveryContent.extend({
  files: z.array(z.string().min(1)), expectedVersion: positive,
})

/** A submitted delivery description that still needs process exit and a code snapshot. */
export type DeliverySubmission = z.output<typeof deliverySubmission>

/** Exit status or a bounded failure classification reported by the native SDK. */
export const scriptOutcome = z.union([
  z.strictObject({ exitCode: z.int(), reason: z.null() }),
  z.strictObject({ exitCode: z.null(), reason: z.enum(['unavailable', 'timed-out', 'interrupted', 'sandbox-denied']) }),
])

const scriptCheck = z.strictObject({
  script: projectScript, sourceSnapshot: digest.nullable(),
  observation: z.strictObject({ time: z.iso.datetime(), outcome: scriptOutcome }).nullable(),
}).refine(check => check.sourceSnapshot !== null || check.observation === null, 'script observation requires its source snapshot')

/** File inventory and fingerprint observed by the Host when sealing a Delivery. */
export const deliveryCodeSnapshot = z.strictObject({
  scope: z.enum(['git', 'declared-files']), baseline: text.nullable(), head: text.nullable(), fingerprint: digest,
  projectScriptCheck: scriptCheck.optional(),
  gitDiffCheck: z.enum(['passed', 'failed', 'not-run']).optional(),
  gitDiffObservation: z.strictObject({ observedAt: z.iso.datetime(), exitCode: z.number().int().nullable() }).optional(),
  files: z.array(z.strictObject({ path: z.string().min(1), status: z.enum(['added', 'modified', 'deleted', 'untracked', 'declared']) })),
})

/** Local native scope evidence saved by the launching Host. */
export const runProcessScope = z.union([z.strictObject({
  identity: z.strictObject({
    kind: z.literal('macos-launchd'), bootId: z.uuid(),
    coalitionId: z.string().regex(/^[1-9][0-9]{0,19}$/),
    service: z.string().regex(/^gui\/\d+\/ai\.deepseek\.dsh\.sdk\.[a-f0-9-]{36}$/),
  }),
  lock: z.strictObject({ device: z.string().regex(/^\d+$/), inode: z.string().regex(/^[1-9]\d*$/) }),
}), z.strictObject({
  identity: z.strictObject({ kind: z.literal('windows-job'), installation: digest, jobId: z.uuid() }),
})])

/** Evidence required to reconcile one active Run after its original Host exits. */
export type RunProcessScope = z.output<typeof runProcessScope>

/** Counts reported by the native SDK adapter, keyed only by protocol observation kind. */
export const nativeActivity = z.partialRecord(z.enum([
  'command', 'fileChange', 'read', 'otherTool', 'completed', 'failed', 'declined', 'allowed', 'denied', 'cancelled',
]), z.int().positive())

type NativeCheckpoint = NonNullable<TaskRunSummary['nativeCheckpoint']>
type CodelyCheckpoint = NonNullable<TaskRunSummary['codelyCheckpoint']>

/** Session and ordered history digest verified by the Codely adapter. */
export const codelyCheckpoint = z.strictObject({
  sessionId: z.string().min(1).transform(brandString<CodelyCheckpoint['sessionId']>),
  digest: digest.transform(brandString<CodelyCheckpoint['digest']>),
})
/**
 * Verify the native turn reported for a continuation against its predecessor.
 * @param prior - the saved position passed to the native executor.
 * @param next - the position returned after the new input completed.
 */
export function verifyNativeSuccessor(
  prior: NativeCheckpoint | CodelyCheckpoint | undefined,
  next: NativeCheckpoint | CodelyCheckpoint,
): void {
  if ('sessionId' in next) {
    if (!prior || !('sessionId' in prior) || prior.sessionId !== next.sessionId || prior.digest === next.digest) {
      throw new Error('continued Codely Run requires advanced history in its original session')
    }
    return
  }
  if (!prior || !('threadId' in prior) || next.threadId !== prior.threadId || next.turnId === prior.turnId) {
    throw new Error('continued Codex Run requires a new turn on its original thread')
  }
}

/** Codex identifiers accepted in a recorded native turn receipt. */
export const nativeCheckpoint = z.strictObject({
  threadId: z.uuid().transform(brandString<NativeCheckpoint['threadId']>),
  turnId: z.uuid().transform(brandString<NativeCheckpoint['turnId']>),
})
/** A retained native turn carries its completion receipt alongside tool counts. */
export const retainedNativeActivity = z.strictObject({ counts: nativeActivity, nativeCheckpoint })

const nativeUsage = nativeTokenTotals.strict().extend({ source: z.enum(['codex-thread-delta', 'acp-prompt', 'codely-journal']) })

/** SDK activity payloads from unretained, Codex and Codely Runs. */
export const nativeActivityReport = z.union([
  z.strictObject({
    counts: nativeActivity, nativeCheckpoint: nativeCheckpoint.optional(),
    codelyCheckpoint: codelyCheckpoint.optional(), usage: nativeUsage.optional(),
  }).refine(({ nativeCheckpoint, codelyCheckpoint }) => !(nativeCheckpoint && codelyCheckpoint), 'conflicting native checkpoints')
    .transform(({ counts, nativeCheckpoint, codelyCheckpoint, usage }) => ({
      counts, checkpoint: nativeCheckpoint ?? codelyCheckpoint, usage,
    })),
  nativeActivity.transform(counts => ({ counts, checkpoint: undefined, usage: undefined })),
])

/**
 * Check that the usage source is valid for a Run's authorized executor and continuation mode.
 * @param run - persisted Run admission.
 * @param usage - validated external executor counters.
 * @param checkpoint - verified Codely history receipt, when available.
 * @returns whether the Run can carry the usage report.
 */
export function matchesNativeUsage(run: Pick<z.output<typeof admission>, 'authorization' | 'mode'>, usage: NativeTokenUsage,
  checkpoint?: z.output<typeof codelyCheckpoint>): boolean {
  if (usage.source === 'codex-thread-delta') return run.authorization?.executor === 'codex'
  if (run.authorization?.executor !== 'codely') return false
  return usage.source === 'acp-prompt' ? run.mode === 'fresh' : !!checkpoint && run.authorization.retainCodelyHistory === true
}

/** Provider-neutral SDK error codes included in Taskboard history. */
export const sdkErrorCode = z.enum(['AUTH', 'QUOTA', 'RATE_LIMIT', 'INVALID_REQUEST', 'CONTEXT_WINDOW_EXCEEDED',
  'NO_ADAPTER', 'SERVER', 'TRANSPORT', 'TIMEOUT', 'UNKNOWN', 'LOCAL_REQUEST_BUDGET_EXHAUSTED'])
/** Provider HTTP status retained with a failed SDK turn. */
export const httpStatus = z.number().int().min(100).max(599)
const sdkFailure = z.union([
  z.strictObject({ code: sdkErrorCode, status: httpStatus.optional() }),
  z.strictObject({ code: z.enum(['BLOCKED', 'MAX_TOKENS']) }),
])

const runFields = z.strictObject({
  admission, admissionFingerprint: digest, taskRevision: positive,
  previousCheckpoint: z.strictObject({
    delivery: z.strictObject({ id: deliveryId, version: positive, snapshot: digest }).nullable().optional(),
    runId, sessionId: identity.shape.sessionId, revision: positive, receipt: text.nullable(), lastEvent: runSessionEvent.nullable(),
  }).optional(),
  workspacePlan: workspacePlanRecord.optional(),
  input: z.strictObject({ title: text, description: text, constraints: text.optional(), riskLevel: riskLevel.optional(),
    workflow: workflow.optional(), milestone: positive.optional(),
    acceptance: z.array(text).min(1), reviewFeedback: z.string().nullable() }),
  control: z.enum(['normal', 'stop_requested', 'finalizing']), connection: z.enum(['connected', 'suspect', 'disconnected']),
  createdAt: z.iso.datetime(), receipt: text.nullable(), endedAt: z.iso.datetime().nullable(),
  inputAttemptedAt: z.iso.datetime().optional(),
  inputStartSeq: z.number().int().nonnegative().optional(),
  sessionNotIncluded: z.literal(true).optional(),
  nativeActivity: nativeActivity.optional(),
  nativeUsage: nativeUsage.optional(),
  nativeCheckpoint: nativeCheckpoint.optional(),
  codelyCheckpoint: codelyCheckpoint.optional(),
  processScope: runProcessScope.optional(),
  lastEvent: runSessionEvent.optional(),
  deliveryDraft: deliverySubmission.extend({ id: deliveryId, fingerprint: digest, scriptCheck: scriptCheck.optional() }).optional(),
  turnOutcome: z.enum(['finished', 'failed', 'interrupted']).optional(),
  sdkFailure: sdkFailure.optional(),
  launchFailure: text.optional(),
  stopFailure: z.enum(['runtime-unavailable', 'deadline', 'runtime-alive', 'scope-unknown', 'scope-occupied', 'observation-failed']).optional(),
  exitEvidence: z.strictObject({ runtimeId: z.uuid(), source: text }).optional(),
  endReason: text.nullable(), endFingerprint: digest.nullable(),
  interactions: z.array(interactionRecord),
})
const claimedRun = runFields.extend({ generation: positive, state: z.enum(['preparing', 'running', 'finished', 'failed', 'interrupted']) })
const unclaimedRun = runFields.extend({ generation: z.null(), state: z.enum(['queued', 'canceled']) })

/** Persisted start snapshot and lifecycle evidence. Only claimed Runs carry a lease generation. */
export const runRecord = z.discriminatedUnion('state', [claimedRun, unclaimedRun]).refine((run) => {
  const executor = run.admission.authorization?.executor
  return !run.nativeActivity || (run.generation !== null && (executor === 'codex' || executor === 'codely'))
}, 'invalid native activity owner').refine(run => !run.nativeUsage
  || (!!run.nativeActivity && matchesNativeUsage(run.admission, run.nativeUsage, run.codelyCheckpoint)),
'invalid native usage owner').refine(run => !run.nativeCheckpoint || (run.generation !== null && run.nativeActivity !== undefined
  && run.admission.authorization?.persistNativeThread === true), 'invalid native checkpoint owner')
  .refine(run => !run.codelyCheckpoint || (run.generation !== null && run.nativeActivity !== undefined
    && run.admission.authorization?.retainCodelyHistory === true), 'invalid Codely checkpoint owner')
  .refine(run => !run.sdkFailure || (run.generation !== null && run.turnOutcome === 'failed' && run.state !== 'finished'),
    'SDK failure requires a claimed Run with a failed turn')
  .refine(run => !run.deliveryDraft || !run.admission.authorization?.retainCodelyHistory || !!run.codelyCheckpoint,
    'missing verified Codely history for delivery').transform((run) => {
    // Older restores marked even a request canceled before it acquired a Session.
    if (run.generation === null) delete run.sessionNotIncluded
    return run
  })
/** Parsed persisted Run, including requests canceled before a lease was assigned. */
export type SavedTaskRun = z.output<typeof runRecord>

/**
 * Project the observation saved when this runtime released its lease.
 * @param run - current or historical Run, including older backups without an observation.
 * @returns the source label when the evidence identifies this settled runtime.
 */
export function runExitObservation(run: SavedTaskRun): Pick<TaskRunSummary, 'exitSource'> {
  return run.endedAt && run.generation !== null && run.exitEvidence?.runtimeId === run.admission.runtimeId
    ? { exitSource: run.exitEvidence.source } : {}
}

/**
 * Project the operator's original authorization without inferring consent for older Runs.
 * @param run - committed Run record.
 * @returns the recorded execution and queue scope, when available.
 */
export function runAuthorization(run: SavedTaskRun): TaskRunAuthorization | undefined {
  const { authorization, commandId, expectedVersion, whenReady } = run.admission
  return authorization && { ...authorization, commandId, authorizedAt: run.createdAt,
    taskVersion: expectedVersion, scope: whenReady ? 'when-ready-once' : 'queue-once' }
}
/** A Run that acquired a runtime lease generation. */
export type TaskRun = z.output<typeof claimedRun>
/** Runtime outcome from the observed live SDK turn. */
export type TurnOutcome = NonNullable<TaskRun['turnOutcome']> | { failure: NonNullable<TaskRun['sdkFailure']> }
/** Host-only Run binding for trusted adapter callbacks. */
export type RuntimeBinding = z.output<typeof binding>
/** Trusted admission input. */
export type RunAdmission = z.input<typeof admission> & {
  runId: TaskRunId
  previousRun: TaskRunId | null
  projectId: ProjectId
  taskId: TaskId
  commandId: CommandId
}

/** Immutable Delivery with evidence against each criterion and an independently captured code fingerprint. */
export const deliveryRecord = deliveryContent.extend({
  modelReviewStatus: z.literal('not-requested').optional(),
  id: deliveryId, runId, projectId, taskId, revision: positive, version: positive, snapshot: digest, code: deliveryCodeSnapshot.optional(),
}).refine(delivery => !delivery.code || delivery.snapshot === delivery.code.fingerprint, 'delivery fingerprint differs from snapshot')
/** Structured handoff accepted by the task service after runtime termination. */
export type TaskDelivery = z.output<typeof deliveryRecord>

/**
 * Identify a sealed delivery independently of its source database.
 * @param delivery - sealed delivery owning the items.
 * @returns the identity used with any file path or project check from the delivery.
 */
export function deliveryReference(delivery: TaskDelivery): DeliveryReference {
  const { id, projectId, taskId, version, snapshot } = delivery
  return { projectId, taskId, deliveryId: id, version, snapshot }
}

/**
 * Resolve a reference against sealed metadata in the requesting project.
 * @param projectId - project that requested the artifact.
 * @param reference - expected delivery, version and inventory entry.
 * @param delivery - committed record retrieved by delivery ID.
 * @returns original file inventory entry or validation result.
 */
export function resolveDeliveryArtifact(projectId: ProjectId, reference: DeliveryArtifactReference, delivery: TaskDelivery | undefined):
{ kind: 'file'; file: DeliveryFile; code: DeliveryCodeSnapshot } | { kind: 'validation'; result: ValidationResult } {
  if (reference.projectId !== projectId || delivery?.projectId !== projectId || delivery.taskId !== reference.taskId
    || delivery.id !== reference.deliveryId) throw new Error('unknown delivery target in this project')
  if (reference.version !== delivery.version || reference.snapshot !== delivery.snapshot) {
    throw new Error('delivery reference differs from the sealed version')
  }
  if (reference.kind === 'validation') {
    const result = validationResults(delivery).find(item => item.check === reference.check)
    if (!result) throw new Error('unknown delivery check')
    return { kind: 'validation', result }
  }
  const code = delivery.code
  const file = code?.files.find(item => item.path === reference.path)
  if (!code || !file) throw new Error('path is outside the delivery snapshot')
  return { kind: 'file', file, code }
}

/** Immutable human decision bound to one delivery version and its code fingerprint. */
export const reviewRecord = z.strictObject({
  commandId, projectId, taskId, deliveryId, revision: positive, deliveryVersion: positive, snapshot: digest,
  verdict: z.enum(['accept', 'return']), assessmentId: commandId.optional(), feedback: z.string(), waivers: z.array(z.strictObject({ criterion: text, reason: text })),
  time: z.iso.datetime(),
})
/** Browser review command with the current Task version. */
export const reviewCommand = reviewRecord.omit({ time: true }).extend({ expectedVersion: positive })
/** Persisted review, including reasons for accepted failed or unexecuted checks. */
export type TaskReview = z.output<typeof reviewRecord>

/**
 * Require one verification entry per admitted criterion, in the confirmed order.
 * @param acceptance - criteria from the Run input snapshot.
 * @param verification - checks supplied with the delivery.
 */
export function verifyCriteria(acceptance: string[], verification: TaskDelivery['verification']): void {
  if (verification.length !== acceptance.length || verification.some((entry, i) => entry.criterion !== acceptance[i])) {
    throw new Error('delivery must cover every original acceptance criterion')
  }
}

/**
 * Require the configured Host check on the sealed code snapshot.
 * @param enabled - project registration setting at capture.
 * @param delivery - stored or restored delivery.
 */
export function verifyProjectCheck(enabled: boolean | undefined, delivery: TaskDelivery): void {
  const check = delivery.code?.gitDiffCheck
  const observation = delivery.code?.gitDiffObservation
  if (observation && (check !== gitCheckStatus(observation.exitCode)
    || (delivery.code?.scope === 'declared-files' && observation.exitCode !== null))) throw new Error('inconsistent project check evidence')
  if ((enabled === true) !== (check !== undefined)
    || (delivery.code?.scope === 'declared-files' && check !== undefined && check !== 'not-run')) {
    throw new Error('inconsistent project check evidence')
  }
}

/**
 * Interpret the exit of the tracked-diff check against a fixed baseline.
 * @param exitCode - observed process status, or null when no exit code was available.
 * @returns outcome of the Git check.
 */
export function gitCheckStatus(exitCode: number | null): ValidationResult['status'] {
  if (exitCode === 0) return 'passed'
  return exitCode === 2 ? 'failed' : 'not-run'
}

/**
 * Read deterministic checks from the sealed delivery, including status-only historical records.
 * @param delivery - delivery with its original code snapshot.
 * @returns the checks associated with that version.
 */
export function validationResults(delivery: Pick<TaskDelivery, 'code' | 'snapshot'>): ValidationResult[] {
  const code = delivery.code
  const results: ValidationResult[] = []
  const script = code?.projectScriptCheck
  if (script) {
    const observed = script.observation
    const reason = !observed ? 'unconfirmed' : script.sourceSnapshot !== delivery.snapshot ? 'snapshot-changed' : observed.outcome.reason
    const exitCode = reason === null ? observed?.outcome.exitCode ?? null : null
    results.push({ check: typeof script.script === 'string' ? `npm-${script.script}` : 'project-script', snapshot: delivery.snapshot,
      status: reason ? 'not-run' : exitCode === 0 ? 'passed' : 'failed', observedAt: observed?.time ?? null, exitCode, reason })
  }
  if (!code?.gitDiffCheck) return results
  const observation = code.gitDiffObservation
  const exitCode = observation?.exitCode ?? null
  let reason: ValidationResult['reason'] = null
  if (code.gitDiffCheck === 'not-run' && observation) {
    reason = code.scope === 'declared-files' ? 'outside-git' : exitCode === null ? 'no-exit-code' : 'unexpected-exit'
  }
  return [{ check: 'git-diff-check', snapshot: delivery.snapshot, status: code.gitDiffCheck,
    observedAt: observation?.observedAt ?? null, exitCode, reason }, ...results]
}

/**
 * Check the assessment selected as a source for an operator's editable return feedback.
 * @param decision - decision against the sealed delivery.
 * @param attempts - saved assessments belonging to this task.
 */
export function verifyReturnAssessment(decision: TaskReview, attempts: readonly ModelReviewAttempt[] | undefined): void {
  if (!decision.assessmentId) return
  const selected = attempts?.find(attempt => attempt.commandId === decision.assessmentId)
  if (decision.verdict !== 'return' || selected?.state !== 'completed' || selected.deliveryId !== decision.deliveryId
    || selected.snapshot !== decision.snapshot) throw new Error('return requires a completed assessment of this delivery')
}

/**
 * Check the evidence required for the recorded human decision.
 * @param delivery - model evidence and any Host check from the reviewed delivery.
 * @param review - decision including feedback and per-criterion waivers.
 */
export function verifyReviewEvidence(
  delivery: Pick<TaskDelivery, 'verification' | 'code' | 'snapshot'>, review: Pick<TaskReview, 'verdict' | 'feedback' | 'waivers'>,
): void {
  if (review.verdict === 'return') {
    if (!review.feedback.trim()) throw new Error('returning a delivery requires feedback')
    return
  }
  const needed = delivery.verification.filter(check => check.status === 'failed' || check.status === 'not-run')
  if (review.waivers.length !== needed.length || needed.some((check, i) => review.waivers[i]?.criterion !== check.criterion
    || !review.waivers[i].reason.trim())) throw new Error('each failed or unexecuted criterion requires a human waiver')
  if (validationResults(delivery).some(check => check.status !== 'passed') && !review.feedback.trim()) {
    throw new Error('accepting an unsuccessful project check requires a reason')
  }
}
