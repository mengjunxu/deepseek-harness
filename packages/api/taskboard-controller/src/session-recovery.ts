/** Read the saved SDK Session through the same persistence provider as the SDK profile. */
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { SessionPersistenceNotFoundError } from '@deepseek-ai/dsh-session-persistence'
import type { SessionEvent, SessionHeader, SessionSeq, SurfaceEvent } from '@deepseek-ai/dsh-session'
import { currentSurface } from '@deepseek-ai/dsh-session-query'
import JsonlSessionPersistence from '@deepseek-ai/dsh-session-persistence-jsonl'
import { z } from 'zod'
import { httpStatus, runSessionEvent, sdkErrorCode, type SavedTaskRun, type TaskRun, type TurnOutcome } from './execution-domain.ts'
import type { RunSessionEvent } from './types.ts'
import { savedTaskInput } from './run-input.ts'

const acceptedUserMessage = z.object({
  id: z.string().min(1),
  source: z.object({ kind: z.literal('user') }),
  content: z.tuple([z.object({ type: z.literal('text'), text: z.string() })]),
})

const outcomes = {
  completed: 'finished', aborted: 'interrupted', interrupted: 'interrupted', forked: undefined,
  blocked: { failure: { code: 'BLOCKED' } }, 'max-tokens': { failure: { code: 'MAX_TOKENS' } },
} as const
const errorFacts = z.object({ code: sdkErrorCode.catch('UNKNOWN'), status: httpStatus.optional().catch(undefined) })
const nonnegativeInteger = z.number().int().nonnegative()
const inputTurnEvent = z.discriminatedUnion('type', [
  z.object({ type: z.literal('turn/start'), data: z.object({ turn: nonnegativeInteger }) }),
  z.object({ type: z.literal('turn/end'), data: z.object({ turn: nonnegativeInteger, reason: z.object({
    kind: z.enum(['completed', 'aborted', 'interrupted', 'forked', 'blocked', 'max-tokens', 'error']),
    error: z.unknown().optional(),
  }) }) }),
  z.object({ type: z.literal('agent/inbox/spliced'), data: z.object({
    target: z.literal('next-turn'), start: nonnegativeInteger, removedCount: nonnegativeInteger.default(0),
    inserted: z.array(z.unknown()), outcome: z.literal('canceled').optional(),
  }) }),
])

/**
 * Select Run history fields from an observed SDK turn ending.
 * @param reason - live SDK notification or the same ending read from Session storage.
 * @returns the Run outcome and classified failure, when the ending belongs to execution.
 */
export function turnOutcome(reason: {
  kind: keyof typeof outcomes | 'error'
  error?: unknown
}): TurnOutcome | undefined {
  if (reason.kind !== 'error') return outcomes[reason.kind]
  const facts = errorFacts.safeParse(reason.error)
  return { failure: facts.success ? facts.data : { code: 'UNKNOWN' } }
}

/**
 * Encode the saved immutable input for SDK prompts and receipt reconciliation.
 * @param run - active Run with the admitted task and selected materials.
 * @returns the exact text sent as the SDK user's message.
 */
export function taskInput(run: SavedTaskRun): string {
  const task = JSON.stringify(savedTaskInput(run))
  if (!run.admission.authorization || run.admission.authorization.executor === 'dsh-sdk') return task
  return [
    task,
    'Complete this task in the supplied workspace. Return only one JSON object for the human reviewer.',
    'Include summary (string), changes, knownIssues, unfinished, files (arrays of strings), and verification.',
    'Use workspace-relative evidence files outside Git, or an empty files array in Git.',
    'For each acceptance criterion in order, include its exact criterion, status (passed, failed, not-run, or not-applicable), and evidence. Explain any check you could not run.',
  ].join('\n')
}

/**
 * Match an inserted SDK user message to the exact text sent for this Run.
 * @param entry - one entry in the Session inbox splice.
 * @param input - text submitted to the SDK.
 * @returns the matching message ID, if present.
 */
export function inputReceipt(entry: unknown, input: string): string | undefined {
  const parsed = acceptedUserMessage.safeParse(entry)
  if (parsed.success && parsed.data.content[0].text === input) return parsed.data.id
}

async function readBoundSession(run: SavedTaskRun, offset: number, signal: AbortSignal, length?: number):
Promise<{ header: SessionHeader; events: readonly SessionEvent[] } | undefined> {
  const { home, sessionId, workspace } = run.admission.session
  const context = new Context()
  try {
    await context.plugin(JsonlSessionPersistence, { root: join(home, 'sessions') })
    const handle = await context.sessionPersistence.open(sessionId, 'read', { signal })
    try {
      if (handle.header.id !== sessionId || handle.header.cwd !== workspace || handle.header.parentSession !== undefined) {
        throw new Error('stored Session does not match the Run')
      }
      const { events } = await handle.read(offset, length, { signal })
      return { header: handle.header, events }
    } finally {
      await handle.close()
    }
  } catch (error) {
    if (!(error instanceof SessionPersistenceNotFoundError)) throw error
  } finally {
    await context.fiber.dispose()
  }
}

/**
 * Read only through the Run's saved position, with exact position verification.
 * @param run - SDK Run with the committed Session event recorded by Taskboard.
 * @param signal - cancels the stored Session read.
 * @returns events through the saved position, or undefined when its evidence is unavailable.
 */
export async function readRunSessionPrefix(run: SavedTaskRun, signal: AbortSignal): Promise<readonly SessionEvent[] | undefined> {
  const last = run.lastEvent
  if (!last) return
  const offset = run.inputStartSeq ?? 0
  if (last.seq < offset) return
  const events = (await readBoundSession(run, offset, signal, last.seq - offset + 1))?.events
  const seen = events?.at(-1)
  if (seen?.seq === last.seq && seen.type === last.type && seen.time === last.time) return events
}

function requiredSession(run: SavedTaskRun, log: Awaited<ReturnType<typeof readBoundSession>>) {
  if (log) return log
  const reason = run.sessionNotIncluded ? 'the backup did not include the prior Session' : 'the original Session is missing'
  throw new Error(`${reason}; restore the original Session files or start fresh`)
}

function verifyInputReceipt(run: SavedTaskRun, events: readonly SessionEvent[]): void {
  if (!run.receipt) return
  const input = taskInput(run)
  if (!events.some(event => event.seq >= (run.inputStartSeq ?? 0) && event.type === 'agent/inbox/spliced'
    && event.data.target === 'next-turn' && event.data.inserted.some(entry => inputReceipt(entry, input) === run.receipt))) {
    throw new Error('stored files do not match the recorded input receipt')
  }
}

/**
 * Read the exact prior Run position for a separate, fresh Session to cite as text.
 * @param run - prior SDK Run with its receipt and last recorded event.
 * @param signal - cancels the original Session read.
 * @returns the validated source identity, inclusive position and folded surface.
 */
export async function readPriorRunHistory(
  run: SavedTaskRun,
  signal: AbortSignal,
): Promise<{ session: SessionHeader; capturedThroughSeq: SessionSeq; replaceGeneration: number; events: SurfaceEvent[] }> {
  const last = run.lastEvent
  if (!last || !run.receipt || (run.admission.authorization && run.admission.authorization.executor !== 'dsh-sdk')) {
    throw new Error('previous Run has no verified SDK history to include')
  }
  const { header, events } = requiredSession(run, await readBoundSession(run, 0, signal))
  const point = events[last.seq]
  if (point?.seq !== last.seq || point.type !== last.type || point.time !== last.time) {
    throw new Error('stored files do not contain the recorded Session position')
  }
  const prefix = events.slice(0, last.seq + 1)
  verifyInputReceipt(run, prefix)
  return { session: header, capturedThroughSeq: last.seq, ...currentSurface(header.id, prefix) }
}

/**
 * Verify the prior Run's saved input receipt and last observed event against its original Session.
 * @param run - prior Run selected for continuation.
 * @param signal - cancels the original Session read.
 */
export async function verifyPriorSession(run: SavedTaskRun, signal: AbortSignal): Promise<void> {
  const { events } = requiredSession(run, await readBoundSession(run, 0, signal))
  const last = run.lastEvent
  if ((run.nativeCheckpoint || run.codelyCheckpoint) && (!last || events.some(event => event.seq > last.seq
    && (event.type === 'turn/start' || event.type === 'turn/end' || event.type === 'agent/inbox/spliced')))) {
    throw new Error('SDK history has advanced beyond the retained Run')
  }
  if (last && !events.some(event => event.seq === last.seq && event.type === last.type && event.time === last.time)) {
    throw new Error('stored files do not contain the recorded Session position')
  }
  verifyInputReceipt(run, events)
}

/**
 * Observe the log position before any new input to a restored Session.
 * @param run - preparing Run whose SDK already opened the requested Session.
 * @param signal - cancels the stored Session read.
 * @returns the first sequence at which the Run's input can appear.
 */
export async function sessionInputStart(run: TaskRun, signal: AbortSignal): Promise<number> {
  if (run.admission.mode === 'fresh') return 0
  const events = (await readBoundSession(run, 0, signal))?.events
  if (!events) throw new Error('restored SDK Session has no readable log')
  return events.length
}

interface ReceiptTrace {
  inboxIndex?: number
  claimingTurn?: number
  outcome?: TurnOutcome
}

/**
 * Tracks only queued messages matching the Run's submitted input across SDK turns.
 * @param input - exact text submitted to the SDK.
 */
export class InputTurnTrace {
  private openTurn: number | undefined
  private readonly receipts = new Map<string, ReceiptTrace>()

  constructor(private readonly input: string) {}

  /**
   * Follow the SDK's committed queue mutations and turn markers in event order.
   * @param raw - one event from the bound SDK stream or stored Session.
   */
  observe(raw: unknown): void {
    const parsed = inputTurnEvent.safeParse(raw)
    if (!parsed.success) return
    const event = parsed.data
    switch (event.type) {
      case 'turn/start':
        this.openTurn = event.data.turn
        break
      case 'turn/end': {
        const outcome = turnOutcome(event.data.reason)
        if (outcome !== undefined) {
          for (const receipt of this.receipts.values()) {
            if (receipt.claimingTurn === event.data.turn) receipt.outcome = outcome
          }
        }
        this.openTurn = undefined
        break
      }
      case 'agent/inbox/spliced': {
        const { start, removedCount, inserted, outcome } = event.data
        for (const receipt of this.receipts.values()) {
          const index = receipt.inboxIndex
          if (index === undefined || index < start) continue
          if (index < start + removedCount) {
            delete receipt.inboxIndex
            if (outcome === undefined && this.openTurn !== undefined) receipt.claimingTurn = this.openTurn
          } else {
            receipt.inboxIndex = index + inserted.length - removedCount
          }
        }
        for (const [offset, entry] of inserted.entries()) {
          const receipt = inputReceipt(entry, this.input)
          if (receipt && !this.receipts.has(receipt)) this.receipts.set(receipt, { inboxIndex: start + offset })
        }
        break
      }
    }
  }

  /**
   * Resolve a received acknowledgement or one unambiguous receipt from the log.
   * @param received - SDK acknowledgement when the Host recorded one.
   * @returns the matching receipt, or undefined when it is absent or ambiguous.
   */
  receipt(received: string | null): string | undefined {
    if (received !== null) return this.receipts.has(received) ? received : undefined
    if (this.receipts.size === 1) return this.receipts.keys().next().value
  }

  /**
   * Read the turn that claimed the acknowledged prompt.
   * @param receipt - acknowledged SDK message id.
   * @returns the claiming turn, when recorded in the inspected events.
   */
  turnFor(receipt: string): number | undefined {
    return this.receipts.get(receipt)?.claimingTurn
  }

  /**
   * Read the outcome of the turn that claimed the acknowledged prompt.
   * @param receipt - acknowledged SDK message id.
   * @returns the captured ending, if this particular receipt has settled.
   */
  outcomeFor(receipt: string): TurnOutcome | undefined {
    return this.receipts.get(receipt)?.outcome
  }
}

/**
 * Read the persisted input and any ending from the originally bound Session.
 * @param run - active Run loaded by the Host from its lease.
 * @param signal - cancels the stored Session read.
 * @returns the matching receipt and latest position, with optional observed turn outcome.
 */
export async function recoverSessionPosition(run: TaskRun, signal: AbortSignal): Promise<{
  receipt: string
  position: RunSessionEvent
  outcome?: TurnOutcome
} | undefined> {
  if (!run.receipt && run.inputStartSeq === undefined) return
  const events = (await readBoundSession(run, run.inputStartSeq ?? 0, signal))?.events
  const last = events?.at(-1)
  if (!events || !last) return
  const trace = new InputTurnTrace(taskInput(run))
  for (const event of events) {
    if (event.type === 'agent/inbox/spliced' || event.type === 'turn/start' || event.type === 'turn/end') trace.observe(event)
  }
  const receipt = trace.receipt(run.receipt)
  if (receipt === undefined) return
  const outcome = trace.outcomeFor(receipt)
  return { receipt, position: runSessionEvent.parse(last), ...outcome && { outcome } }
}
