/** Portable Taskboard history and atomic restoration into an empty database. */
import { createHash, randomUUID } from 'node:crypto'
import { isAbsolute } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { planRevisionAt, runCriteria } from './milestones.ts'
import { brandString } from '@deepseek-ai/dsh-brand'
import type { Domain, DomainTransaction } from '@deepseek-ai/dsh-storage-domain'
import { z } from 'zod'
import { checkRelations } from './relations.ts'
import { startCommand, taskboardDomain, type TaskRecord } from './domain.ts'
import { operatorStartFingerprint, reviewFingerprint } from './execution.ts'
import { matchesInputConfirmation } from './run-input.ts'
import { continuesSession, deliveryReference, matchesWorkspace, resolveDeliveryArtifact, runAuthorization, runExitObservation,
  validationResults, verifyCriteria,
  verifyNativeSuccessor, verifyReviewEvidence, verifyReturnAssessment, verifyProjectCheck,
  type SavedTaskRun, type TaskDelivery, type TaskReview, type TaskRun } from './execution-domain.ts'
import type { CommandId, DeliveryId, ProjectId, TaskboardRestore, TaskId, TaskRunId } from './types.ts'

type Tx = DomainTransaction<typeof taskboardDomain>
const tables = taskboardDomain.tables
const slot = 'execution'
const format = 'dsh-taskboard-backup'
const archiveVersion = 1

const envelope = z.strictObject({
  format: z.literal(format), version: z.literal(archiveVersion), createdAt: z.iso.datetime(),
  domainVersion: z.literal(taskboardDomain.version), sha256: z.string().regex(/^[a-f0-9]{64}$/),
  payload: z.unknown(),
})
const payloadSchema = z.strictObject({
  includesSessions: z.literal(false),
  projects: z.array(tables.projects.valueSchema),
  tasks: z.array(tables.tasks.valueSchema),
  runs: z.array(tables.runs.valueSchema),
  deliveries: z.array(tables.deliveries.valueSchema),
  reviews: z.array(tables.reviews.valueSchema),
  queue: tables.queue.valueSchema,
  generation: z.number().int().positive().nullable(),
})
type Payload = z.output<typeof payloadSchema>

function digest(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex')
}

function values<V>(entries: ReadonlyArray<readonly [string, V]>): V[] {
  return [...entries].sort(([a], [b]) => a.localeCompare(b)).map(([, value]) => value)
}

function snapshot(tx: Tx): Payload {
  return {
    includesSessions: false,
    projects: values(tx.entries('projects')),
    tasks: values(tx.entries('tasks')),
    runs: values(tx.entries('runs')),
    deliveries: values(tx.entries('deliveries')),
    reviews: values(tx.entries('reviews')),
    queue: tx.get('queue', slot) ?? [],
    generation: tx.get('slots', slot)?.generation ?? null,
  }
}

function unique<K extends string, V>(records: V[], key: (value: V) => K): Map<K, V> {
  const entries = new Map(records.map(value => [key(value), value]))
  if (entries.size !== records.length) throw new Error('backup contains duplicate record IDs')
  return entries
}

function sessionKey(run: SavedTaskRun): string {
  const { home, sessionId } = run.admission.session
  return JSON.stringify([home, sessionId])
}

function validateRunHistory(task: TaskRecord, runs: ReadonlyMap<TaskRunId, SavedTaskRun>, admitted: Set<TaskRunId>,
  deliveriesByRun: ReadonlyMap<TaskRunId, TaskDelivery>): void {
  let latest: TaskRun | undefined
  for (const event of task.activity) {
    if (event.action !== 'run-requested') continue
    const run = event.runId && runs.get(brandString<TaskRunId>(event.runId))
    if (!run || admitted.has(run.admission.runId) || run.admission.taskId !== task.task.id || event.revision !== run.taskRevision
      || event.commandId !== run.admission.commandId || event.fingerprint !== run.admissionFingerprint) {
      throw new Error('backup has invalid Run metadata')
    }
    const current = run.admission
    if (current.previousRun !== (latest?.admission.runId ?? null)) throw new Error('backup has invalid Run history')
    if (latest && run.generation !== null && run.generation <= latest.generation) {
      throw new Error('backup Run lease generations are out of order')
    }
    const point = run.previousCheckpoint
    if (point && (!latest || point.runId !== latest.admission.runId || point.sessionId !== latest.admission.session.sessionId
      || point.revision !== latest.taskRevision || (point.receipt !== null && point.receipt !== latest.receipt)
      || !isDeepStrictEqual(point.lastEvent, latest.lastEvent ?? null))) throw new Error('backup has an inconsistent Run checkpoint')
    if (point?.delivery !== undefined) {
      const delivery = deliveriesByRun.get(point.runId)
      const expected = delivery ? { id: delivery.id, version: delivery.version, snapshot: delivery.snapshot } : null
      if (!isDeepStrictEqual(point.delivery, expected)) throw new Error('backup has an inconsistent checkpoint delivery')
    }
    if (current.mode === 'resume' ? !latest || (current.authorization?.executor === 'codex' && !latest.nativeCheckpoint)
      || (current.authorization?.executor === 'codely' && !latest.codelyCheckpoint) || !continuesSession(latest.admission, current)
      : latest?.admission.session.sessionId === current.session.sessionId) throw new Error('backup has invalid Run history')
    if (current.mode === 'resume' && run.codelyCheckpoint) verifyNativeSuccessor(latest?.codelyCheckpoint, run.codelyCheckpoint)
    if (current.mode === 'resume' && run.nativeCheckpoint) verifyNativeSuccessor(latest?.nativeCheckpoint, run.nativeCheckpoint)
    if (current.authorization) {
      const { commandId, projectId, taskId, expectedVersion, whenReady, mode, previousRun, materials } = current
      if (!current.model || !run.workspacePlan) throw new Error('backup has incomplete Run authorization')
      const request = startCommand.parse({ commandId, projectId, taskId, expectedVersion, mode, previousRun, materials, whenReady,
        ...(current.artifacts && { artifacts: current.artifacts }),
        ...(current.authorization.retainCodelyHistory && { retainCodelyHistory: true }),
        ...(current.authorization.persistNativeThread && { persistNativeThread: true }),
        ...(current.authorization.executor !== 'dsh-sdk' && { nativeExecutor: current.authorization.executor }),
        confirmation: run.workspacePlan.confirmation, ...(current.projectScript && { confirmedScript: current.projectScript }),
        ...(current.projectMemory && { confirmedProjectMemoryRevision: current.projectMemory.revision }),
        ...(current.previousHistory && { includePreviousHistory: true }),
        ...(current.confirmedInput && { confirmedInput: current.confirmedInput.digest }), ...current.authorization.routeSelection === 'operator-confirmed'
          && { confirmedRoute: { provider: current.session.provider, model: current.model } } })
      if (operatorStartFingerprint(request) !== run.admissionFingerprint || !matchesInputConfirmation(run)) {
        throw new Error('backup has inconsistent Run authorization')
      }
    }
    admitted.add(current.runId)
    if (run.generation !== null) latest = run
  }
  if (task.latestRun !== (latest?.admission.runId ?? null)) throw new Error('backup has invalid Run history')
}

function validateReviewHistory(tasks: readonly TaskRecord[], runs: ReadonlyMap<TaskRunId, SavedTaskRun>,
  reviews: ReadonlyMap<CommandId, TaskReview>, deliveries: ReadonlyMap<DeliveryId, TaskDelivery>): void {
  const recorded = new Set<CommandId>()
  for (const task of tasks) {
    let previous: TaskReview | undefined
    let stage = 1
    let revision = 0
    for (const event of task.activity) {
      if (event.revision !== revision || event.action === 'reopened') {
        revision = event.revision
        stage = 1
      }
      if (event.action === 'run-requested' && event.runId) {
        const run = runs.get(brandString<TaskRunId>(event.runId))
        if (run?.input.workflow?.template === 'task.milestone.v1' && (run.taskRevision !== revision || run.input.milestone !== stage)) {
          throw new Error('backup Run milestone differs from human acceptance history')
        }
        if (run?.input.reviewFeedback !== (previous?.verdict === 'return' ? previous.feedback : null)) {
          throw new Error('backup has inconsistent review history for Run feedback')
        }
      }
      if (event.action !== 'accepted' && event.action !== 'returned') continue
      const decision = reviews.get(event.commandId)
      if (!decision || recorded.has(event.commandId) || decision.taskId !== task.task.id || event.actor !== 'operator'
        || deliveries.get(decision.deliveryId)?.runId !== event.runId
        || event.action !== (decision.verdict === 'accept' ? 'accepted' : 'returned')
        || event.fingerprint !== reviewFingerprint(decision, event.version - 1)) throw new Error('backup has inconsistent review history')
      recorded.add(event.commandId)
      if (decision.verdict === 'accept') {
        if (task.revisions[decision.revision - 1]?.workflow?.template === 'task.milestone.v1'
          && (decision.revision !== revision || !event.runId || runs.get(brandString<TaskRunId>(event.runId))?.input.milestone !== stage)) {
          throw new Error('backup has inconsistent milestone acceptance')
        }
        stage++
      }
      previous = decision
    }
    if (task.task.workflow?.template === 'task.milestone.v1' && (task.task.status === 'done') !== (stage > task.task.workflow.steps.length)) {
      throw new Error('backup task status differs from milestone acceptance')
    }
    if (task.lastReview !== (previous?.commandId ?? null)) throw new Error('backup has inconsistent review history')
  }
  if (recorded.size !== reviews.size) throw new Error('backup has an unbound review')
}

function validateRelations(snapshot: Payload): void {
  const projects = unique(snapshot.projects, item => item.project.id)
  const tasks = unique(snapshot.tasks, item => item.task.id)
  const runs = unique(snapshot.runs, item => item.admission.runId)
  const deliveries = unique(snapshot.deliveries, item => item.id)
  const reviews = unique(snapshot.reviews, item => item.commandId)
  const queue = new Set(snapshot.queue)
  if (queue.size !== snapshot.queue.length) throw new Error('backup contains a duplicate queued Run')
  for (const [id, entry] of projects) {
    if (!isAbsolute(entry.project.root) || new Set(entry.order).size !== entry.order.length
      || entry.order.some(taskId => tasks.get(taskId)?.task.projectId !== id)) throw new Error('backup has invalid project metadata')
  }
  for (const { task, revisions } of tasks.values()) {
    const latest = revisions.at(-1)
    if (!latest || revisions.some((item, index) => item.revision !== index + 1)
      || latest.revision !== task.revision || latest.title !== task.title || latest.description !== task.description
      || (latest.riskLevel ?? null) !== (task.riskLevel ?? null)
      || !isDeepStrictEqual(latest.workflow ?? null, task.workflow ?? null)
      || (latest.constraints ?? '') !== (task.constraints ?? '')
      || !isDeepStrictEqual(latest.acceptance, task.acceptance)) throw new Error('backup has invalid requirements history')
  }
  const sessions = new Map<string, TaskId>()
  const generations = new Set<number>()
  for (const [id, run] of runs) {
    const a = run.admission
    if (run.exitEvidence && !runExitObservation(run).exitSource) {
      throw new Error('backup exit evidence does not belong to a claimed Run')
    }
    if (run.generation !== null) {
      if (generations.has(run.generation)) throw new Error('backup contains duplicate Run lease generations')
      generations.add(run.generation)
    }
    const task = tasks.get(a.taskId)
    const revision = task?.revisions[run.taskRevision - 1]
    if (!revision || run.input.title !== revision.title || run.input.description !== revision.description.trim()
      || (run.input.riskLevel ?? null) !== (revision.riskLevel ?? null)
      || !isDeepStrictEqual(run.input.workflow ?? null, revision.workflow ?? null)
      || (run.input.constraints ?? '') !== (revision.constraints ?? '') || !isDeepStrictEqual(run.input.acceptance, runCriteria(revision, run.input.milestone))) {
      throw new Error('backup Run input does not match its requirements revision')
    }
    const prior = a.previousRun ? runs.get(a.previousRun) : undefined
    const project = projects.get(a.projectId)
    for (const artifact of a.artifacts ?? []) resolveDeliveryArtifact(a.projectId, artifact, deliveries.get(artifact.deliveryId))
    if (!isDeepStrictEqual(a.projectScript, project?.project.projectScript) || (a.projectScript && !a.authorization)) {
      throw new Error('backup has inconsistent project script authorization')
    }
    const memory = project?.projectMemory
    if (a.projectMemory && (!memory || a.projectMemory.revision > memory.revision
      || (a.projectMemory.revision === memory.revision && a.projectMemory.text !== memory.text))) {
      throw new Error('backup has inconsistent project memory')
    }
    if (run.workspacePlan && !matchesWorkspace(run.workspacePlan, a.workspace)) throw new Error('backup Run workspace differs from its plan')
    const queued = run.state === 'queued'
    if (task.task.projectId !== a.projectId || a.previousRun === id || (a.previousRun && prior?.admission.taskId !== a.taskId)
      || run.processScope || run.control !== 'normal' || run.connection !== 'disconnected'
      || queued !== queue.has(id) || queued !== (task.activeRun === id) || queued !== (run.endedAt === null)
      || run.state === 'running' || run.state === 'preparing' || run.interactions.some(item => item.state === 'pending')
      || (run.generation !== null && run.generation > (snapshot.generation ?? 0))
      || !isAbsolute(a.session.home) || !isAbsolute(a.workspace.directory) || a.session.workspace !== a.workspace.directory) {
      throw new Error('backup has invalid Run metadata')
    }
    const key = sessionKey(run)
    const owner = sessions.get(key)
    if (owner && owner !== a.taskId) throw new Error('backup references a Session from multiple tasks')
    sessions.set(key, a.taskId)
  }
  if (snapshot.queue.some(id => !runs.has(id))) throw new Error('backup queue references a missing Run')
  const deliveriesByRun = unique(snapshot.deliveries, item => item.runId)
  const admitted = new Set<TaskRunId>()
  for (const [id, entry] of tasks) {
    const modelCommands = new Set<CommandId>()
    for (const attempt of entry.modelReviews ?? []) {
      const delivery = deliveries.get(attempt.deliveryId)
      if (modelCommands.has(attempt.commandId) || attempt.taskId !== id || attempt.projectId !== entry.task.projectId
        || delivery?.taskId !== id || delivery.snapshot !== attempt.snapshot) throw new Error('backup has an unbound model review')
      modelCommands.add(attempt.commandId)
    }
    validateRunHistory(entry, runs, admitted, deliveriesByRun)
    if (entry.task.relations) checkRelations(entry.task, entry.task.relations, key => tasks.get(key)?.task)
    const latest = entry.latestRun ? runs.get(brandString<TaskRunId>(entry.latestRun)) : undefined
    const active = entry.activeRun ? runs.get(brandString<TaskRunId>(entry.activeRun)) : undefined
    const lastReview = entry.lastReview ? reviews.get(entry.lastReview) : undefined
    if (entry.task.status === 'done' && (lastReview?.verdict !== 'accept' || lastReview.deliveryId !== entry.currentDelivery
      || lastReview.revision !== entry.task.revision)) throw new Error('backup completed task has no matching acceptance')
    if (!projects.has(entry.task.projectId) || (entry.latestRun && latest?.admission.taskId !== id)
      || (entry.activeRun && active?.admission.taskId !== id) || (entry.lastReview && lastReview?.taskId !== id)
      || new Set(entry.deliveryIds).size !== entry.deliveryIds.length
      || (entry.currentDelivery && entry.currentDelivery !== entry.deliveryIds.at(-1))
      || entry.deliveryIds.some(deliveryId => deliveries.get(deliveryId)?.taskId !== id)
      || entry.activity.some(item => item.runId && runs.get(brandString<TaskRunId>(item.runId))?.admission.taskId !== id)) {
      throw new Error('backup has invalid task metadata')
    }
  }
  if (admitted.size !== runs.size) throw new Error('backup has invalid Run metadata')
  for (const [id, item] of deliveries) {
    const task = tasks.get(item.taskId)
    const run = runs.get(item.runId)
    if (!task?.deliveryIds.includes(id) || task.task.projectId !== item.projectId || run?.admission.taskId !== item.taskId
      || run.state !== 'finished' || run.taskRevision !== item.revision) throw new Error('backup has an unbound delivery')
    verifyProjectCheck(projects.get(item.projectId)?.project.checkTrackedDiff, item)
    if (!isDeepStrictEqual(run.admission.projectScript, item.code?.projectScriptCheck?.script)) throw new Error('backup has inconsistent project script evidence')
    verifyCriteria(run.input.acceptance, item.verification)
  }
  for (const item of reviews.values()) {
    const task = tasks.get(item.taskId)
    const delivery = deliveries.get(item.deliveryId)
    if (!task || task.task.projectId !== item.projectId || delivery?.taskId !== item.taskId || delivery.revision !== item.revision
      || delivery.version !== item.deliveryVersion || delivery.snapshot !== item.snapshot) {
      throw new Error('backup has an unbound review')
    }
    verifyReturnAssessment(item, task.modelReviews)
    verifyReviewEvidence(delivery, item)
  }
  validateReviewHistory(snapshot.tasks, runs, reviews, deliveries)
}

function readArchive(archive: string): Payload {
  const parsed: unknown = JSON.parse(archive)
  const { sha256, ...document } = envelope.parse(parsed)
  if (digest([document.format, document.version, document.createdAt, document.domainVersion, document.payload]) !== sha256) {
    throw new Error('backup checksum does not match its content')
  }
  const payload = payloadSchema.parse(document.payload)
  validateRelations(payload)
  return payload
}

/** Taskboard export and restore for authenticated operators. */
export class TaskboardBackup {
  /** @param domain - authoritative Taskboard storage. */
  constructor(private readonly domain: Domain<typeof taskboardDomain>) {}

  /**
   * Create a versioned archive of a quiescent Taskboard for an empty destination.
   * @returns a checksummed JSON file with Taskboard history and Session metadata.
   */
  async exportBackup(): Promise<string> {
    const data = await this.domain.transaction((tx) => {
      if (tx.get('slots', slot)?.active) throw new Error('wait for the active Run to exit before backing up Taskboard')
      return snapshot(tx)
    })
    const payload: Payload = { ...data, runs: data.runs.map(({ processScope: _scope, ...run }) => run) }
    const createdAt = new Date().toISOString()
    const domainVersion = taskboardDomain.version
    const sha256 = digest([format, archiveVersion, createdAt, domainVersion, payload])
    return JSON.stringify({ format, version: archiveVersion, createdAt, domainVersion, sha256, payload }, null, 2)
  }

  /**
   * Export one project's requirements, Run summaries, explicitly selected materials and human reviews.
   * @param projectId - project selected by the operator.
   * @returns a JSON handoff document for reading outside Taskboard.
   */
  async exportHandoff(projectId: ProjectId): Promise<string> {
    const data = await this.domain.transaction(snapshot)
    const project = data.projects.find(item => item.project.id === projectId)
    if (!project) throw new Error('unknown project')
    const tasks = data.tasks.filter(item => item.task.projectId === projectId)
      .map(({ task, revisions, activity, modelReviews }) => ({ task, revisions, activity, ...(modelReviews && { modelReviews }) }))
    const requirements = new Map(tasks.map(({ task, revisions }) => [task.id, revisions]))
    const runs = data.runs.filter(run => run.admission.projectId === projectId).map(run => ({
      authorization: runAuthorization(run),
      planRevision: planRevisionAt(requirements.get(run.admission.taskId) ?? [], run.taskRevision),
      runId: run.admission.runId, taskId: run.admission.taskId, previousRun: run.admission.previousRun,
      sessionId: run.admission.session.sessionId, ...(run.previousCheckpoint && { previousCheckpoint: run.previousCheckpoint }),
      ...(run.admission.model && { route: { provider: run.admission.session.provider, model: run.admission.model } }),
      revision: run.taskRevision, state: run.state, workspace: run.admission.workspace, receipt: run.receipt,
      createdAt: run.createdAt, endedAt: run.endedAt, endReason: run.endReason, ...runExitObservation(run),
      ...(run.sdkFailure && { sdkFailure: run.sdkFailure }),
      ...(run.nativeActivity && { nativeActivity: run.nativeActivity }),
      ...(run.nativeUsage && { nativeUsage: run.nativeUsage }),
      ...(run.nativeCheckpoint && { nativeCheckpoint: run.nativeCheckpoint }),
      ...(run.codelyCheckpoint && { codelyCheckpoint: run.codelyCheckpoint }),
      lastEvent: run.lastEvent, selectedMaterials: run.admission.materials,
      ...(run.admission.artifacts && { selectedArtifacts: run.admission.artifacts }),
    }))
    const deliveries = data.deliveries.filter(item => item.projectId === projectId)
      .map(delivery => ({ ...delivery, reference: deliveryReference(delivery), validationResults: validationResults(delivery) }))
    const reviews = data.reviews.filter(item => item.projectId === projectId)
    return JSON.stringify({ format: 'dsh-taskboard-handoff', version: 1, project: project.project, tasks, runs, deliveries, reviews }, null, 2)
  }

  /**
   * Validate and restore history atomically. Waiting Runs become canceled historical entries.
   * @param archive - full versioned backup document selected by the operator.
   * @returns counts for the restored records and explicitly omitted Session data.
   */
  async restore(archive: string): Promise<TaskboardRestore> {
    const data = readArchive(archive)
    const now = new Date().toISOString()
    const tasks = unique(data.tasks, item => item.task.id)
    return this.domain.transaction((tx) => {
      if (Object.keys(tables).some(name => tx.entries(name as keyof typeof tables).length)) {
        throw new Error('restore requires an empty Taskboard database')
      }
      const sessions = new Set<string>()
      for (const run of data.runs) {
        const { runId, taskId } = run.admission
        if (run.state === 'queued') {
          tx.set('runs', runId, { ...run, state: 'canceled', endedAt: now, endReason: 'queue entry canceled during restore' })
          continue
        }
        if (run.state === 'canceled') {
          tx.set('runs', runId, run)
          continue
        }
        tx.set('runs', runId, { ...run, sessionNotIncluded: true })
        const key = sessionKey(run)
        sessions.add(key)
        tx.set('sessions', key, taskId)
      }
      for (const [id, task] of tasks) {
        if (task.activeRun) {
          const runId = task.activeRun
          task.activeRun = null
          task.task.version++
          task.activity.push({
            commandId: brandString<CommandId>(randomUUID()), version: task.task.version, revision: task.task.revision,
            actor: 'operator', action: 'run-canceled', runId, time: now, fingerprint: digest(['restored without queue', runId]),
          })
        }
        tx.set('tasks', id, task)
      }
      for (const item of data.projects) tx.set('projects', item.project.id, item)
      for (const item of data.deliveries) tx.set('deliveries', item.id, item)
      for (const item of data.reviews) tx.set('reviews', item.commandId, item)
      if (data.generation !== null) tx.set('slots', slot, { generation: data.generation, active: null })
      return { projects: data.projects.length, tasks: tasks.size, missingSessions: sessions.size, canceledQueuedRuns: data.queue.length }
    })
  }
}
