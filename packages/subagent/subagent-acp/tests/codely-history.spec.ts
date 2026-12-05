import { client, methods, type AnyMessage } from '@agentclientprotocol/sdk'
import { expect, it } from 'vitest'
import { CodelyHistory } from '../src/codely-history.ts'

const sessionId = 'native-session'
const prompt = [{ type: 'text', text: 'question' }] as const
const output = [{ type: 'text', text: 'answer' }] as const
const messages = [{ role: 'user', ...prompt[0] }, { role: 'assistant', ...output[0] }]
const update = { sessionUpdate: 'replace_history', messages, feed: ['entry'], tools: [], tasks: [] }

function notification(history: object = update, id = sessionId): AnyMessage {
  return { jsonrpc: '2.0', method: methods.client.session.update, params: { sessionId: id, update: history } }
}

function peer(frames: AnyMessage[], responseId = sessionId) {
  let incoming!: ReadableStreamDefaultController<AnyMessage>
  const history = new CodelyHistory('/workspace')
  const stream = history.observe({
    readable: new ReadableStream({ start(controller) { incoming = controller } }),
    writable: new WritableStream({ write(request) {
      if (!('id' in request)) throw new Error('expected an ACP request')
      for (const frame of frames) incoming.enqueue(frame)
      incoming.enqueue({ jsonrpc: '2.0', id: request.id, result: { sessionId: responseId } })
    } }),
  })
  const connection = client({ name: 'history-test' }).connect(stream)
  return { history, agent: connection.agent, close: () => { incoming.close() } }
}

it('binds the receipt to ordered history and checks newly appended answers', async () => {
  const frames = [notification()]
  const { history, agent, close } = peer(frames)
  try {
    const { checkpoint, range } = await history.completed(agent, sessionId, prompt, output)
    expect(range).toBeUndefined()
    await expect(history.reopen(agent, sessionId, checkpoint.digest)).resolves.toEqual({ sessionId })
    await expect(history.completed(agent, sessionId, prompt, output)).rejects.toThrow('completed exchange')
    frames[0] = notification({ ...update, messages: [...messages, ...messages], feed: ['entry', 'next'] })
    const { checkpoint: next } = await history.completed(agent, sessionId, prompt, output)
    expect(next.digest).not.toBe(checkpoint.digest)
    await expect(history.reopen(agent, sessionId, checkpoint.digest)).rejects.toThrow('saved position')
  } finally { close() }
})

it('verifies tool summaries against this prompt and returns only identified text messages', async () => {
  const summary = { role: 'assistant', type: 'text', text: 'Tool calls:\n- ReadFile (Success)' }
  const rows = [{ ...messages[0], id: 'input' }, summary, { ...messages[1], id: 'reply' }]
  const tools = [null, { toolCallId: 'read-1', title: 'ReadFile', status: 'completed' }]
  const frames = [notification({ ...update, messages: rows, tools })]
  const { history, agent, close } = peer(frames)
  try {
    await expect(history.completed(agent, sessionId, prompt, output)).rejects.toThrow('completed exchange')
    const live = new Map([['read-1', 'completed']] as const)
    const { range } = await history.completed(agent, sessionId, prompt, output, live)
    expect(range).toEqual({ input: rows[0], replies: [rows[2]] })
    frames[0] = notification({ ...update, messages: [rows[0], { ...summary, text: summary.text + '\n- ReadFile (Success)' }, rows[2]], tools })
    await expect(history.completed(agent, sessionId, prompt, output, live)).rejects.toThrow('completed exchange')
    frames[0] = notification({ ...update, messages: [rows[0], { ...summary, id: 'actual-text' }, rows[2]], tools })
    await expect(history.completed(agent, sessionId, prompt, output, live)).rejects.toThrow('completed exchange')
    frames[0] = notification({ ...update, messages: [rows[0], { ...summary, text: 'Tool calls:\n- ReadFile (Error)' }, rows[2]],
      tools: [{ toolCallId: 'read-1', title: 'ReadFile', status: 'failed' }] })
    await expect(history.completed(agent, sessionId, prompt, [...output, { type: 'reasoning', text: 'thought' }],
      new Map([['read-1', 'failed']]))).resolves.toMatchObject({ range })
  } finally { close() }
})

it.each([
  ['missing notification', [], sessionId],
  ['foreign notification', [notification(update, 'another')], sessionId],
  ['different response session', [notification()], 'another'],
  ['duplicate notification', [notification(), notification()], sessionId],
  ['empty messages', [notification({ ...update, messages: [] })], sessionId],
  ['missing feed', [notification({ ...update, feed: null })], sessionId],
  ['different answer', [notification({ ...update, messages: [messages[0], { ...messages[1], text: 'other' }] })], sessionId],
] as const)('rejects %s', async (_label, frames, id) => {
  const { history, agent, close } = peer([...frames], id)
  try { await expect(history.completed(agent, sessionId, prompt, output)).rejects.toThrow('Codely') }
  finally { close() }
})
