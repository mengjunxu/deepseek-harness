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
    const checkpoint = await history.completed(agent, sessionId, prompt, output)
    await expect(history.reopen(agent, sessionId, checkpoint.digest)).resolves.toEqual({ sessionId })
    await expect(history.completed(agent, sessionId, prompt, output)).rejects.toThrow('completed exchange')
    frames[0] = notification({ ...update, messages: [...messages, ...messages], feed: ['entry', 'next'] })
    const next = await history.completed(agent, sessionId, prompt, output)
    expect(next.digest).not.toBe(checkpoint.digest)
    await expect(history.reopen(agent, sessionId, checkpoint.digest)).rejects.toThrow('saved position')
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
