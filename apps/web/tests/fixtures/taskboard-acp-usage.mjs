/** Forward the real Codely ACP conversation and retain only usage observations. */
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { appendFileSync } from 'node:fs'
import { createInterface } from 'node:readline'

import { hashEvidence, tokenFields } from './taskboard-codely-usage-history.mjs'

const [observationPath, ...args] = process.argv.slice(2)
const child = spawn('codely', args, { stdio: ['pipe', 'pipe', 'inherit'] })
const prompts = new Set()
const observeHistory = process.env.DSH_FIXTURE_OBSERVE_REOPEN === '1'
let historyCwd
let answer = ''
const requests = createInterface({ input: process.stdin })
const responses = createInterface({ input: child.stdout })

function record(evidence) {
  appendFileSync(observationPath, JSON.stringify(evidence) + '\n')
}

requests.on('line', (line) => {
  const message = JSON.parse(line)
  if (observeHistory && message.method === 'session/new') historyCwd = message.params.cwd
  if (message.method === 'session/prompt') {
    prompts.add(message.id)
    if (observeHistory) answer = ''
    if (observeHistory) record({ event: 'prompt_start', sessionId: message.params.sessionId,
      inputHash: hashEvidence(message.params.prompt.find(part => part.type === 'text')?.text) })
  }
})

responses.on('line', (line) => {
  const message = JSON.parse(line)
  if (message.method === 'session/update' && message.params?.update?.sessionUpdate === 'usage_update') {
    const { used, size } = message.params.update
    record({ event: 'usage_update', used, size, duringPrompt: prompts.size > 0 })
  }
  if (observeHistory && prompts.size > 0 && message.method === 'session/update'
    && ['tool_call', 'tool_call_update'].includes(message.params?.update?.sessionUpdate)) {
    const { sessionUpdate, toolCallId, title, status } = message.params.update
    record({ event: sessionUpdate, toolCallId, title, status })
  }
  if (observeHistory && prompts.size > 0 && message.method === 'session/update'
    && message.params?.update?.sessionUpdate === 'agent_message_chunk' && message.params.update.content?.type === 'text') {
    answer += message.params.update.content.text
    if (process.env.DSH_FIXTURE_KILL_CODELY_AFTER_CHUNK === '1') {
      record({ event: 'process_killed', signal: 'SIGKILL' })
      child.kill('SIGKILL')
    }
  }
  if (observeHistory && message.method === 'session/update'
    && message.params?.update?.sessionUpdate === 'replace_history') {
    const { messages, feed, tools, tasks } = message.params.update
    const { sessionId } = message.params
    record({ event: 'replace_history', sessionId,
      digest: hashEvidence([historyCwd, sessionId, messages, feed, tools, tasks]),
      assistantTextHash: hashEvidence(messages.filter(row => row.role === 'assistant' && row.type === 'text').map(row => row.text).join('')),
      messages: messages.map(row => ({ role: row.role, type: row.type, id: row.id,
        textHash: typeof row.text === 'string' ? hashEvidence(row.text) : undefined,
        ...(!row.id && /^Tool calls:\n(?:- [\w-]+(?: \([\w-]+\))?\n?)+$/.test(row.text) && { toolSummary: row.text }), ...tokenFields(row) })),
      tools: tools.map(({ toolCallId, title, status }) => ({ toolCallId, title, status })),
      metadata: tokenFields({ feed, tools, tasks }),
    })
  }
  if (prompts.delete(message.id)) {
    const usage = message.result?.usage
    record({ event: 'prompt_response', fields: Object.keys(message.result ?? {}),
      stopReason: message.result?.stopReason, ...(observeHistory && { assistantTextHash: hashEvidence(answer) }), usage: usage ? {
        inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, totalTokens: usage.totalTokens,
      } : null })
  }
})

child.stdin.on('error', (error) => {
  if (error.code !== 'EPIPE') throw error
})
process.stdin.pipe(child.stdin)
child.stdout.pipe(process.stdout)
const [code] = await once(child, 'close')
requests.close()
responses.close()
process.stdin.pause()
process.exitCode = code ?? 1
