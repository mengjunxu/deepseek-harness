/** Attribute settled SDK requests to the turn that claimed the saved Taskboard input. */
import type { SessionEvent, SessionSeq } from '@deepseek-ai/dsh-session'
import type { SavedTaskRun } from './execution-domain.ts'
import { InputTurnTrace, readRunSessionPrefix, taskInput } from './session-recovery.ts'
import type { TaskRunUsage, TaskRunUsageRecord } from './types.ts'

const pageSize = 50

/**
 * Read metadata-only loop settlements verified against one Run's original input.
 * @param run - validated Run in the configured SDK Session storage.
 * @param before - exclusive Session sequence for an older page, or null for the latest page.
 * @param signal - cancels the stored Session read.
 * @returns the bounded page, or unavailable when the original receipt or position cannot be verified.
 */
export async function readRunUsage(run: SavedTaskRun, before: SessionSeq | null, signal: AbortSignal): Promise<TaskRunUsage> {
  if (!run.receipt || (run.admission.authorization && run.admission.authorization.executor !== 'dsh-sdk')) {
    return { status: 'unavailable' }
  }
  const events = await readRunSessionPrefix(run, signal)
  if (!events) return { status: 'unavailable' }

  const trace = new InputTurnTrace(taskInput(run))
  for (const event of events) {
    if (event.type === 'agent/inbox/spliced' || event.type === 'turn/start' || event.type === 'turn/end') trace.observe(event)
  }
  const turn = trace.turnFor(run.receipt)
  if (turn === undefined) return { status: 'unavailable' }
  return usagePage(events, turn, before)
}

function usagePage(events: readonly SessionEvent[], turn: number, before: SessionSeq | null): TaskRunUsage {
  const steps = new Set<SessionSeq>()
  let end = events.length
  for (const [index, event] of events.entries()) {
    if (event.type === 'step/start' && event.data.turn === turn) steps.add(event.seq)
    if (event.type === 'turn/end' && event.data.turn === turn) {
      end = index
      break
    }
  }
  const records: TaskRunUsageRecord[] = []
  let oldest: SessionSeq | null = null
  for (const event of events.slice(0, end).reverse()) {
    if (event.type !== 'llm/request-accounting' || (before !== null && event.seq >= before)) continue
    const { provider, model, usageSource, outcome, usage, loopAttempt } = event.data
    if (!loopAttempt || !steps.has(loopAttempt.stepStartSeq) || loopAttempt.stepStartSeq >= event.seq) continue
    if (records.length === pageSize) return { status: 'observed', records, nextBefore: oldest }
    oldest = event.seq
    records.push({ seq: event.seq, provider, model, usageSource, outcome, usage })
  }
  return { status: 'observed', records, nextBefore: null }
}
