/** Read token counts from the Codely CLI v1 journal for a verified ACP exchange. */
import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import { open, realpath } from 'node:fs/promises'
import { homedir, platform } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { nativeTokenTotals, type NativeTokenUsage } from '@deepseek-ai/dsh-subagent'
import { record, type CodelyMessageRange, type CodelyTools } from './codely-history.ts'

function journalRecord(line: string): Record<string, unknown> & { seq: number } {
  const row: unknown = JSON.parse(line)
  if (!record(row) || typeof row.seq !== 'number' || !Number.isSafeInteger(row.seq) || row.seq < 0) {
    throw new Error('invalid Codely journal row')
  }
  return { ...row, seq: row.seq }
}

/** Fold only messages first inserted at or after the verified input. */
class JournalRange {
  private seq = -1
  private readonly prior = new Set<string>()
  private readonly messages = new Map<string, Record<string, unknown>>()

  constructor(private readonly sessionId: string, private readonly projectHash: string, private readonly inputId: string) {}

  add(line: string): void {
    const { t, seq, msg, msgId, v, durableSessionId, projectHash } = journalRecord(line)
    const first = this.seq < 0
    if (!first && seq !== this.seq + 1) throw new Error('Codely journal sequence is discontinuous')
    this.seq = seq
    if (first) {
      if (t !== 'header' || v !== 1 || durableSessionId !== this.sessionId || projectHash !== this.projectHash) {
        throw new Error('invalid Codely journal header')
      }
      return
    }
    if (t === 'session' || t === 'ckpt' || t === 'handoff') return
    if (t === 'del' && typeof msgId === 'string') {
      if (msgId === this.inputId || (this.messages.size !== 0 && !this.prior.has(msgId))) throw new Error('Codely removed a Run message')
      this.prior.add(msgId)
      return
    }
    if (t !== 'put' || !record(msg) || typeof msg.id !== 'string' || msg.id.length === 0) {
      throw new Error('unsupported Codely journal record')
    }
    if (this.prior.has(msg.id)) return
    if (!this.messages.size && msg.id !== this.inputId) {
      this.prior.add(msg.id)
      return
    }
    const previous = this.messages.get(msg.id)
    if (previous && previous.type !== msg.type) throw new Error('Codely changed a Run message role')
    this.messages.set(msg.id, msg)
  }

  usage({ input, replies }: CodelyMessageRange, tools: CodelyTools): NativeTokenUsage | undefined {
    const user = this.messages.get(input.id)
    if (user?.type !== 'user' || user.content !== input.text) return
    const observedTools = new Map(tools)
    let replyIndex = 0
    let lastId: string | undefined
    let inputTokens = 0
    let outputTokens = 0
    let totalTokens = 0
    for (const [id, message] of this.messages) {
      if (id === input.id) continue
      lastId = id
      if (message.type !== 'gemini' || !record(message.tokens)) return
      if (message.toolCalls !== undefined) {
        if (!Array.isArray(message.toolCalls)) return
        for (const call of message.toolCalls) {
          if (!record(call) || typeof call.id !== 'string') return
          const status = observedTools.get(call.id)
          if (status === undefined || call.status !== (status === 'completed' ? 'success' : 'error')) return
          observedTools.delete(call.id)
        }
      }
      const reply = replies[replyIndex]
      if (id === reply?.id) {
        if (message.content !== reply.text) return
        replyIndex++
      } else if (message.content !== '' || !Array.isArray(message.toolCalls) || !message.toolCalls.length) return
      const totals = nativeTokenTotals.safeParse({ inputTokens: message.tokens.input, outputTokens: message.tokens.output,
        totalTokens: message.tokens.total })
      if (!totals.success) return
      inputTokens += totals.data.inputTokens
      outputTokens += totals.data.outputTokens
      totalTokens += totals.data.totalTokens
    }
    if (replyIndex !== replies.length || lastId !== replies.at(-1)?.id || observedTools.size) return
    const combined = nativeTokenTotals.safeParse({ inputTokens, outputTokens, totalTokens })
    if (combined.success) return { source: 'codely-journal', ...combined.data }
  }
}

/**
 * Import one stable, workspace-scoped journal range. Missing or unverifiable counters leave usage absent.
 * @param spec - working directory and child environment overrides.
 * @param sessionId - verified Codely session UUID.
 * @param range - verified ACP input and replies.
 * @param tools - terminal tool calls observed during this prompt.
 * @param signal - Run cancellation signal.
 * @returns deduplicated provider counters, when the complete range is attributable.
 */
export async function readCodelyJournalUsage(spec: { cwd: string; env: Record<string, string> }, sessionId: string,
  range: CodelyMessageRange, tools: CodelyTools, signal: AbortSignal): Promise<NativeTokenUsage | undefined> {
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(sessionId) || !range.replies.length) return
  const home = spec.env[platform() === 'win32' ? 'USERPROFILE' : 'HOME'] ?? homedir()
  if (!isAbsolute(home)) return
  const projectHash = createHash('sha256').update(spec.cwd).digest('hex')
  try {
    const file = join(await realpath(home), '.codely-cli', 'tmp', projectHash, 'chats', `${sessionId}.jsonl`)
    if (await realpath(file) !== file) return
    const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    try {
      const before = await handle.stat({ bigint: true })
      if (!before.isFile()) return
      const journal = new JournalRange(sessionId, projectHash, range.input.id)
      let pending = ''
      for await (const chunk of handle.createReadStream({ encoding: 'utf8', autoClose: false, signal })) {
        const lines = (pending + String(chunk)).split('\n')
        pending = lines.splice(-1).join('')
        for (const line of lines) journal.add(line)
      }
      const after = await handle.stat({ bigint: true })
      if (pending || before.size !== after.size || before.mtimeNs !== after.mtimeNs || before.ctimeNs !== after.ctimeNs) return
      return journal.usage(range, tools)
    } finally {
      await handle.close()
    }
  } catch {
    // Usage is optional. Journal contents and filesystem errors stay local to the reader.
    return undefined
  }
}
