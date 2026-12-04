/** Verified Codely session/new history receipts on the ACP client's decoded stream. */
import { createHash } from 'node:crypto'
import { methods, type AnyMessage, type ClientConnection, type Stream } from '@agentclientprotocol/sdk'
import { brandString } from '@deepseek-ai/dsh-brand'
import type { ContentBlock } from '@deepseek-ai/dsh-llm'
import type { SubagentResult } from '@deepseek-ai/dsh-subagent'

type Checkpoint = NonNullable<SubagentResult['codelyCheckpoint']>
type Agent = ClientConnection['agent']
type History = { messages: Record<string, unknown>[]; tools: unknown[]; digest: Checkpoint['digest'] }
type Read = { sessionId: string; update?: Record<string, unknown>; duplicate?: true }

/**
 * Validate an object from Codely's decoded JSON.
 * @param value - decoded wire or journal value.
 * @returns whether named fields can be inspected.
 */
export function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** Terminal tool observations from the live ACP prompt. */
export type CodelyTools = ReadonlyMap<string, 'completed' | 'failed'>

type Message = { id: string; text: string }

/** IDs and text of the live exchange confirmed by an exact history reopen. */
export type CodelyMessageRange = { input: Message; replies: readonly Message[] }

function identified(row: Record<string, unknown>): row is Record<string, unknown> & Message {
  return typeof row.id === 'string' && row.id.length > 0 && typeof row.text === 'string'
}

function isToolSummary(row: Record<string, unknown>, tools: Map<string, number>): boolean {
  const prefix = 'Tool calls:\n'
  if (row.id !== undefined || typeof row.text !== 'string' || !row.text.startsWith(prefix)) return false
  const lines = row.text.slice(prefix.length).trimEnd().split('\n')
  const remaining = new Map<string, number>()
  for (const line of lines) {
    const available = remaining.get(line) ?? tools.get(line)
    if (!available) return false
    remaining.set(line, available - 1)
  }
  for (const [line, count] of remaining) tools.set(line, count)
  return true
}

function hash(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex')
}

/** One ACP process's verified history position; only an explicitly scoped reopen supplies evidence. */
export class CodelyHistory {
  private pending?: Read
  private previous?: History

  constructor(private readonly cwd: string) {}

  /**
   * Consume proprietary history notifications before the SDK's standard session-update parser.
   * @param stream - decoded ACP transport.
   * @returns the stream carrying ordinary protocol messages to the SDK.
   */
  observe(stream: Stream): Stream {
    return { writable: stream.writable, readable: stream.readable.pipeThrough(new TransformStream<AnyMessage, AnyMessage>({
      transform: (message, controller) => {
        if ('method' in message && !('id' in message) && message.method === methods.client.session.update
          && record(message.params) && record(message.params.update) && message.params.update.sessionUpdate === 'replace_history') {
          const pending = this.pending
          if (pending && message.params.sessionId === pending.sessionId) {
            if (pending.update) pending.duplicate = true
            pending.update = message.params.update
          }
          return
        }
        controller.enqueue(message)
      },
    })) }
  }

  private async read(agent: Agent, sessionId: string): Promise<History> {
    const pending: Read = { sessionId }
    this.pending = pending
    try {
      const session = await agent.request(methods.agent.session.new, {
        cwd: this.cwd, mcpServers: [], _meta: { codely: { resumeSessionId: sessionId } },
      })
      const update = pending.update
      if (session.sessionId !== sessionId || pending.duplicate || !update || !Array.isArray(update.messages)
        || !update.messages.length || !update.messages.every(record) || !Array.isArray(update.feed) || !update.feed.length
        || !Array.isArray(update.tools) || !Array.isArray(update.tasks)) {
        throw new Error('Codely did not return the requested session history')
      }
      const digest = hash([this.cwd, sessionId, update.messages, update.feed, update.tools, update.tasks])
      return { messages: update.messages, tools: update.tools, digest: brandString<Checkpoint['digest']>(digest) }
    } finally {
      delete this.pending
    }
  }

  /**
   * Reopen a session before submitting input and compare its full ordered history.
   * @param agent - initialized ACP connection.
   * @param sessionId - saved native session.
   * @param digest - prior workspace and history digest.
   * @returns verified session identity for prompt submission.
   */
  async reopen(agent: Agent, sessionId: string, digest: Checkpoint['digest']): Promise<{ sessionId: string }> {
    const history = await this.read(agent, sessionId)
    if (history.digest !== digest) throw new Error('Codely session history does not match its saved position')
    this.previous = history
    return { sessionId }
  }

  /**
   * Verify that persisted messages append the observed exchange before returning a new receipt.
   * @param agent - ACP connection which completed the prompt.
   * @param sessionId - native session receiving the prompt.
   * @param prompt - submitted text.
   * @param output - assistant text observed live.
   * @param liveTools - terminal tool calls observed during the prompt.
   * @returns provider-local history receipt and message range when every text has an ID.
   */
  async completed(agent: Agent, sessionId: string, prompt: readonly ContentBlock[], output: readonly ContentBlock[],
    liveTools: CodelyTools = new Map()): Promise<{ checkpoint: Checkpoint; range?: CodelyMessageRange }> {
    const { messages, tools, digest } = await this.read(agent, sessionId)
    const prior = this.previous?.messages ?? []
    const [user, ...answers] = messages.slice(prior.length)
    const answer = output.map(block => block.type === 'text' ? block.text : '').join('')
    const summaries = new Map<string, number>()
    const unmatched = new Map(liveTools)
    for (const tool of tools) {
      if (!record(tool) || typeof tool.toolCallId !== 'string' || typeof tool.title !== 'string') continue
      const status = unmatched.get(tool.toolCallId)
      if (status && status === tool.status) {
        const line = `- ${tool.title} (${status === 'completed' ? 'Success' : 'Error'})`
        summaries.set(line, (summaries.get(line) ?? 0) + 1)
        unmatched.delete(tool.toolCallId)
      }
    }
    const replies = answers.filter(row => row.role === 'assistant' && row.type === 'text' && !isToolSummary(row, summaries))
    if (hash(messages.slice(0, prior.length)) !== hash(prior) || !user || user.role !== 'user' || user.type !== 'text'
      || prompt.length !== 1 || prompt[0]?.type !== 'text' || user.text !== prompt[0].text || !answer.trim()
      || answers.some(row => row.role === 'user') || answers.at(-1)?.role !== 'assistant'
      || replies.some(row => typeof row.text !== 'string') || replies.map(row => row.text).join('') !== answer) {
      throw new Error('Codely retained history does not contain the completed exchange')
    }
    const checkpoint = { sessionId: brandString<Checkpoint['sessionId']>(sessionId), digest }
    return { checkpoint, ...(identified(user) && replies.every(identified) && { range: { input: user, replies } }) }
  }
}
