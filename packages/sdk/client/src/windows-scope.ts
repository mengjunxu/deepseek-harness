/** Windows SDK Job ownership and observation after a Host restart. */
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { namedWindowsJobPresence, ownNamedWindowsJob, windowsInstallationId } from '@deepseek-ai/dsh-win32-process'
import type { RuntimeProcessOptions } from './launch.ts'

const relay = fileURLToPath(new URL('../windows-runtime.mjs', import.meta.url))
const prefix = 'Global\\ai.deepseek.dsh.sdk.'
const jobIdPattern = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/
type Membership = 'empty' | 'occupied' | 'unknown'

/** Job created before SDK launch in one Windows installation's kernel namespace. */
export interface WindowsProcessScopeIdentity {
  readonly kind: 'windows-job'
  readonly installation: string
  readonly jobId: string
}

/**
 * Reobserve an originally owned Job after losing its Host.
 * @param identity - identity saved after creation, before launching the SDK.
 * @param home - private SDK home used by the launching Host.
 * @param signal - cancellation of the observation.
 * @returns empty only with a quiescence receipt and no remaining Job handle.
 */
export async function observeSavedWindowsProcessScope(
  identity: WindowsProcessScopeIdentity, home: string, signal: AbortSignal,
): Promise<Membership> {
  signal.throwIfAborted()
  if (process.platform !== 'win32' || !jobIdPattern.test(identity.jobId) || identity.installation !== windowsInstallationId()) return 'unknown'
  const name = prefix + identity.jobId
  const state = namedWindowsJobPresence(name)
  if (state !== 'absent') return state === 'present' ? 'occupied' : 'unknown'
  try {
    return await readFile(exitReceipt(home, identity.jobId), { encoding: 'utf8', signal }) === name ? 'empty' : 'unknown'
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error
    return 'unknown'
  }
}

function exitReceipt(home: string, jobId: string): string {
  return join(home, `taskboard-job-${jobId}.exit`)
}

/** Own the Job until this SDK client closes or its Host exits. */
export class WindowsSdkScope {
  private job: ReturnType<typeof ownNamedWindowsJob> | undefined
  private identity: WindowsProcessScopeIdentity | undefined
  private released = false

  /** @param home - absolute private SDK home used for restart evidence. */
  constructor(private readonly home: string) {}

  /** @returns the exact Job identity to persist before launching the SDK. */
  prepare(): WindowsProcessScopeIdentity {
    if (!this.identity) {
      const installation = windowsInstallationId()
      const jobId = randomUUID()
      mkdirSync(this.home, { recursive: true })
      this.job = ownNamedWindowsJob(prefix + jobId)
      this.identity = { kind: 'windows-job', installation, jobId }
    }
    return this.identity
  }

  /**
   * Start the private relay, which attaches itself before spawning the resolved SDK command.
   * @param runtime - resolved dsh profile launch.
   * @returns the relay's JSON-RPC stdio carrier.
   */
  spawn(runtime: RuntimeProcessOptions): ChildProcessWithoutNullStreams {
    const identity = this.prepare()
    if (this.released) throw new Error('Windows SDK Job has already been released')
    const loader = runtime.sourceLoader ? ['--import', runtime.sourceLoader] : []
    // The watcher must outlive libuv's Windows child Job when the Host dies.
    return spawn(process.execPath, [...loader, relay, 'watch', prefix + identity.jobId, exitReceipt(this.home, identity.jobId), runtime.command, ...runtime.args], {
      cwd: runtime.cwd, env: runtime.environment(), stdio: ['pipe', 'pipe', 'pipe', 'ipc'], detached: true, windowsHide: true,
    }) as ChildProcessWithoutNullStreams
  }

  /**
   * Observe the launched Job's membership, including descendants left after the relay exits.
   * @param signal - membership observation deadline.
   * @returns empty after the last member exits, or unknown without ownership evidence.
   */
  async wait(signal: AbortSignal): Promise<Membership> {
    signal.throwIfAborted()
    const job = this.job
    while (job && this.job === job) {
      if (job.empty()) return 'empty'
      await delay(20, undefined, { signal })
    }
    return this.identity ? observeSavedWindowsProcessScope(this.identity, this.home, signal) : 'unknown'
  }

  /**
   * Terminate any survivors, wait for quiescence, and release the owner handle.
   * @param signal - deadline for observing the terminated scope.
   */
  async close(signal: AbortSignal): Promise<void> {
    const job = this.job
    if (!job) return
    try {
      if (!job.empty()) {
        job.terminate()
        await this.wait(signal)
      }
    } finally {
      job.close()
      this.job = undefined
      this.released = true
    }
  }
}
