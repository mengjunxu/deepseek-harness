/** Exercise the built ACP provider with Codely, synthetic prompts and a loopback model. */
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const load = createRequire(new URL('../../../../packages/subagent/subagent-acp/package.json', import.meta.url))
const { Context } = load('@deepseek-ai/cordis')
const root = await realpath(await mkdtemp(join(tmpdir(), 'dsh-codely-checkpoint-')))
const cwd = join(root, 'workspace')
const other = join(root, 'other')
const replies = ['First answer ' + randomUUID(), 'Second answer ' + randomUUID()]
const requests = []
const endpoint = createServer(async (req, res) => {
  if (req.url === '/v1/models') {
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ data: [{ id: 'fixture-model' }] }))
    return
  }
  if (req.url !== '/v1/chat/completions' || req.method !== 'POST') { res.writeHead(404).end(); return }
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  requests.push(JSON.parse(Buffer.concat(chunks)).messages)
  const answer = replies[requests.length - 1]
  if (!answer) { res.writeHead(400).end(); return }
  res.writeHead(200, { 'Content-Type': 'text/event-stream' })
  for (const [delta, finish] of [[{ role: 'assistant', content: answer }, null], [{}, 'stop']]) {
    res.write('data: ' + JSON.stringify({ id: 'fixture', model: 'fixture-model', object: 'chat.completion.chunk',
      choices: [{ index: 0, delta, finish_reason: finish }] }) + '\n\n')
  }
  res.end('data: [DONE]\n\n')
})
const ctx = new Context()
try {
  await mkdir(join(root, '.codely-cli'))
  await writeFile(join(root, '.codely-cli', 'settings.json'), JSON.stringify({ selectedAuthType: 'openai' }))
  await mkdir(cwd)
  await mkdir(other)
  await once(endpoint.listen(0, '127.0.0.1'), 'listening')
  await ctx.plugin(load('@deepseek-ai/dsh-session-projection').default)
  await ctx.plugin(load('@deepseek-ai/dsh-subagent').default)
  await ctx.plugin(load('@deepseek-ai/dsh-subprocess-local').default)
  await ctx.plugin(load('@deepseek-ai/dsh-subagent-acp'), { providerName: 'codely', command: 'codely', codelyHistory: true,
    args: ['--experimental-acp', '--no-upm', '--no-telemetry', '--no-auto-edit-memory', '--disable-next-speaker-check', '--no-agents',
      '--auth-type', 'openai', '--wire-api', 'chat', '--openai-base-url', 'http://127.0.0.1:' + endpoint.address().port + '/v1',
      '--model', 'fixture-model', '--flash', 'fixture-model', '--approval-mode', 'plan', '--path-policy', 'strict'],
    permission: 'reject', env: { CODELY_LITELLM_LOGGER_NO_EMIT: '1', DEV: 'true', HOME: root, CUSTOM_AUTH: '1', OPENAI_API_KEY: 'loopback-only',
      HTTPS_PROXY: 'http://127.0.0.1:1', HTTP_PROXY: 'http://127.0.0.1:1', NO_PROXY: 'localhost,127.0.0.1' } })
  const start = (text, codelyHistory, directory = cwd) => ctx.subagents.start('codely', { parent: { id: 'probe', session: { header: { cwd: directory } } },
    prompt: [{ type: 'text', text }], signal: AbortSignal.timeout(30_000), codelyHistory })
  const complete = async (text, position, answer) => {
    const run = await start(text, position)
    try {
      const result = await run.result
      assert.equal(result.stopReason, 'completed', result.diagnostic)
      assert.deepEqual(result.output, [{ type: 'text', text: answer }])
      assert.match(result.codelyCheckpoint.digest, /^[0-9a-f]{64}$/)
      return result.codelyCheckpoint
    } finally { await run.dispose() }
  }
  const marker = 'Remember ' + randomUUID()
  const followup = 'Continue the prior exchange.'
  const first = await complete(marker, 'retain', replies[0])
  const refuse = async (position, directory) => {
    const count = requests.length
    await assert.rejects(start(followup, position, directory).then(async run => {
      await run.dispose()
    }), /stage: new-session/)
    assert.equal(requests.length, count)
  }
  await refuse({ ...first, sessionId: randomUUID() })
  await refuse({ ...first, digest: '0'.repeat(64) })
  await refuse(first, other)
  const second = await complete(followup, first, replies[1])
  assert.equal(second.sessionId, first.sessionId)
  assert.notEqual(second.digest, first.digest)
  await refuse(first)
  assert.equal(requests.length, 2)
  let previousIndex = -1
  for (const [role, text] of [['user', marker], ['assistant', replies[0]], ['user', followup]]) {
    const index = requests[1].findIndex(row => row.role === role && (row.content === text ||
      (Array.isArray(row.content) && row.content.some(part => part.text === text))))
    assert.ok(index > previousIndex)
    previousIndex = index
  }
  console.log(JSON.stringify({ completedTurns: 2, modelRequests: requests.length, priorExchangeInSecondInput: true,
    unknownIdRejected: true, wrongDigestRejected: true, wrongDirectoryRejected: true, outdatedHistoryRejected: true }))
} finally {
  try { await ctx.fiber.dispose() } finally {
    endpoint.closeAllConnections()
    if (endpoint.listening) { const closed = once(endpoint, 'close'); endpoint.close(); await closed }
    await rm(root, { recursive: true, force: true })
  }
}
