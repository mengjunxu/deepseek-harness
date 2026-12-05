/** Dispatch one Taskboard SDK Session input to a deployment-registered native adapter. */
import type { Context } from '@deepseek-ai/cordis'
import { ToolCallId } from '@deepseek-ai/dsh-llm'
import type { NativeActivityKind, SubagentResult } from '@deepseek-ai/dsh-subagent'
import z from '@deepseek-ai/schemastery'
import { codelyCheckpoint, nativeCheckpoint } from './execution-domain.ts'
import { submitTaskDelivery } from './sdk-tools.ts'
import { taskDeliveryToolArgs, taskReadResult } from './tool-protocol.ts'
import type { NativeTaskExecutor } from './types.ts'

export const name = 'taskboard-native-executor'
export const inject = ['subagents']

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** Required by SDK startup when the Host selects a native Run. */
    taskboardNativeExecutor: NativeTaskExecutor
  }
}

/** Native provider named in the operator's saved authorization. */
interface Config {
  executor: NativeTaskExecutor
  persistNativeThread?: boolean
  resumeNativeThread?: string
  codelyHistory?: string
}

export const Config: z<Config> = z.object({
  executor: z.union(['codex', 'codely'] as const).required(),
  persistNativeThread: z.boolean(),
  resumeNativeThread: z.string(),
  codelyHistory: z.string(),
})

/** Execute the SDK root input once, await child disposal, and submit validated evidence for human review.
 * @param ctx - SDK profile with its named subagent provider.
 * @param config - native executor confirmed at Run admission.
 */
export function apply(ctx: Context, { executor, persistNativeThread, resumeNativeThread, codelyHistory }: Config): void {
  const prior = resumeNativeThread ? nativeCheckpoint.parse(JSON.parse(resumeNativeThread)) : undefined
  const history: unknown = codelyHistory ? JSON.parse(codelyHistory) : undefined
  const position = history === undefined || history === 'retain' ? history : codelyCheckpoint.parse(history)
  if ((position && executor !== 'codely') || ((persistNativeThread || prior) && executor !== 'codex') || (prior && !persistNativeThread)) {
    throw new Error('Native history authorization does not match the configured executor')
  }
  let started = false
  ctx.on('agent/pre-step', async ({ agent, turn, step, messages, signal }, next) => {
    const decision = await next()
    if (decision.kind === 'reject') return decision
    const [input] = messages
    if (started || (!prior && (!position || position === 'retain') && turn !== 1) || step !== 1 || messages.length !== 1 || input?.content.length !== 1 || input.content[0]?.type !== 'text') {
      throw new Error('Taskboard native execution requires one fresh SDK input')
    }
    const host = ctx.get('sdkHost')
    if (!host || !decision.messages.includes(input)) throw new Error('Taskboard SDK did not admit the native Run input')
    if (!ctx.subagents.getProvider(executor)?.usesParentCwd) {
      throw new Error(`Taskboard requires a ${executor} provider that uses the Run workspace`)
    }
    started = true
    const counts: Partial<Record<NativeActivityKind, number>> = {}
    const run = await ctx.subagents.start(executor, { parent: agent, prompt: [...input.content], signal,
      ...(position && { codelyHistory: position }),
      ...(prior && { resumeNativeThread: prior }),
      ...(persistNativeThread && { persistNativeThread: true }),
      onNativeActivity(kind) { counts[kind] = (counts[kind] ?? 0) + 1 },
    })
    let result: SubagentResult
    try {
      result = await run.result
    } finally {
      await run.dispose()
    }
    signal.throwIfAborted()
    const callId = ToolCallId(input.id)
    const checkpoint = persistNativeThread && result.stopReason === 'completed' ? result.nativeCheckpoint : undefined
    const codely = position && result.stopReason === 'completed' ? result.codelyCheckpoint : undefined
    const activity = { counts, ...(codely && { codelyCheckpoint: codely }), ...(checkpoint && { nativeCheckpoint: checkpoint }),
      ...(result.nativeUsage && { usage: result.nativeUsage }) }
    await host.callHostTool(agent, callId, 'taskboard/native-activity', activity, signal)
    if (position && result.stopReason === 'completed' && !codely) throw new Error('Codely did not return verified history')
    if (persistNativeThread && result.stopReason === 'completed' && !checkpoint) throw new Error('Codex did not return the requested native checkpoint')
    if (result.stopReason !== 'completed') throw new Error(`Taskboard ${executor} stopped with ${result.stopReason}`)
    const output = result.output.map(block => block.type === 'text' ? block.text : '').join('')
    let report: unknown
    try {
      report = JSON.parse(output)
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error
      throw new Error('Native executor returned an invalid JSON delivery')
    }
    const content = taskDeliveryToolArgs.omit({ expected_version: true }).parse(report)
    const task = taskReadResult.parse(await host.callHostTool(agent, callId, 'taskboard/read', {}, signal))
    await submitTaskDelivery(ctx, host, { agent, callId, signal }, { ...content, expected_version: task.version })
    return { kind: 'enter', messages: [] }
  })
  ctx.provide('taskboardNativeExecutor', executor)
}
