/** Local model endpoints for exercising native product processes inside the Taskboard SDK. */
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { Context } from '@deepseek-ai/cordis'
import JsonlSessionPersistence from '@deepseek-ai/dsh-session-persistence-jsonl'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'

const reports = [JSON.stringify({ summary: 'Native delivery', changes: ['Checked the task requirements'], knownIssues: [], unfinished: [], files: [],
  verification: [{ criterion: 'Synchronize the details', status: 'passed', evidence: 'Read the confirmed fixture requirements' }] }), null, 'invalid delivery']

function fileReport(access) {
  const written = access === 'write'
  return JSON.stringify({ summary: written ? 'Native edit delivered' : 'Native edit denied',
    changes: written ? ['Updated notes.txt'] : [], knownIssues: [], unfinished: written ? [] : ['Update notes.txt'],
    files: [], verification: [{ criterion: 'Update notes.txt', status: written ? 'passed' : 'failed',
      evidence: written ? 'The native tool wrote notes.txt' : 'The native tool could not write notes.txt' }] })
}

function codexFileCall(access, line) {
  const command = access === 'read' ? 'cat notes.txt' : "printf '%s\\n' '" + line.replaceAll("'", "'\\''") + "' > notes.txt"
  const approval = access === 'deny' ? { sandbox_permissions: 'require_escalated', justification: 'Request approval for the fixture edit' } : {}
  return { kind: 'advertisedFunctionCall', choices: [
    { name: 'exec_command', arguments: { cmd: command, ...approval } },
    { name: 'shell_command', arguments: { command, ...approval } },
  ] }
}

/** Configure the actual Codex binary, or an explicitly requested signed-in Codely CLI, against loopback. */
export async function nativeFixture(executor, root, installed, { fileAccess, workspace, line = 'native edit', holdFileResult, replyGate, reportUsage = false, recordLocalUsage = false } = {}) {
  const fileResult = holdFileResult ? null : fileAccess === 'read' ? JSON.stringify({ ...JSON.parse(reports[0]),
    changes: ['Read the uncommitted handoff note'], verification: [{ criterion: 'Synchronize the details', status: 'passed', evidence: 'Read notes.txt' }],
  }) : fileReport(fileAccess)
  const overlay = join(root, executor + '.yml')
  const adapter = executor === 'codex' ? 'subagent-codex' : 'subagent-acp'
  const name = installed ? createRequire(join(process.cwd(), 'package.json')).resolve('@deepseek-ai/dsh-' + adapter) : fileURLToPath(new URL('../../../../packages/subagent/' + adapter + '/lib/index.js', import.meta.url))
  let fixture, config
  try {
    if (executor === 'codex') {
      const { startResponsesFixture } = await import('../../../../packages/subagent/subagent-codex/tests/responses-fixture.ts')
      const reply = text => text === null ? { kind: 'hold' } : { kind: 'complete', text, waitFor: replyGate }
      fixture = await startResponsesFixture(fileAccess
        ? [codexFileCall(fileAccess, line), reply(fileResult)]
        : [...reports, reports[0]].map(reply))
      const home = join(root, 'codex')
      await mkdir(home)
      await writeFile(join(home, 'config.toml'), [
        'model_provider = "fixture"', fileAccess === 'write' ? 'sandbox_mode = "workspace-write"' : 'sandbox_mode = "read-only"', 'check_for_update_on_startup = false',
        '[model_providers.fixture]', 'name = "Loopback"', 'base_url = ' + JSON.stringify(fixture.baseUrl),
        'env_key = "OPENAI_API_KEY"', 'wire_api = "responses"', 'requires_openai_auth = false', '[analytics]', 'enabled = false',
      ].join('\n'))
      config = { model: 'fixture-model', permissionMode: 'never', env: { HOME: root, CODEX_HOME: home, OPENAI_API_KEY: 'loopback-fixture',
        HTTP_PROXY: 'http://127.0.0.1:1', HTTPS_PROXY: 'http://127.0.0.1:1', NO_PROXY: '127.0.0.1,localhost' } }
    } else {
      const requests = []
      const usageSamples = [
        { prompt_tokens: 137, completion_tokens: 29, total_tokens: 166 },
        { prompt_tokens: 281, completion_tokens: 47, total_tokens: 328 },
        { prompt_tokens: 397, completion_tokens: 53, total_tokens: 450 },
      ]
      const sentUsage = []
      const acpUsagePath = join(root, 'codely-acp-usage.jsonl')
      const server = createServer(async (req, res) => {
        if (req.method === 'GET' && req.url === '/v1/models') {
          res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ object: 'list', data: [{ id: 'fixture-model', object: 'model' }] }))
          return
        }
        if (req.method !== 'POST' || req.url !== '/v1/chat/completions') { res.writeHead(404).end(); return }
        const chunks = []
        for await (const chunk of req) chunks.push(chunk)
        requests.push({ path: req.url, body: JSON.parse(Buffer.concat(chunks)) })
        const responseId = recordLocalUsage ? 'native-' + requests.length : 'native'
        const multi = recordLocalUsage === 'multi'
        const call = (fileAccess || multi) && requests.length === 1
        const readFileCall = fileAccess === 'read' || multi
        const revised = reports[0].replace('Native delivery', 'Revised native delivery')
        const script = fileAccess ? [undefined, fileResult] : multi ? [undefined, reports[0], revised]
          : recordLocalUsage ? [reports[0], revised] : [...reports, revised]
        const text = script[requests.length - 1]
        if (text === null) return
        if (replyGate && !call) await replyGate
        if (res.destroyed) return
        if (!text && !call) { res.writeHead(400).end(); return }
        res.writeHead(200, { 'Content-Type': 'text/event-stream' })
        const delta = call ? { role: 'assistant', tool_calls: [{ index: 0, id: 'edit-notes', type: 'function',
          function: { name: readFileCall ? 'read_file' : 'write_file',
            arguments: JSON.stringify(readFileCall ? { absolute_path: join(await workspace, 'notes.txt') }
              : { file_path: join(await workspace, 'notes.txt'), content: line + '\n' }) } }] }
          : { role: 'assistant', content: text }
        for (const [part, finish] of [[delta, null], [{}, call ? 'tool_calls' : 'stop']]) {
          res.write('data: ' + JSON.stringify({ id: responseId, object: 'chat.completion.chunk', created: 1, model: 'fixture-model',
            choices: [{ index: 0, delta: part, finish_reason: finish }] }) + '\n\n')
        }
        if (reportUsage) {
          const reported = usageSamples[recordLocalUsage ? requests.length - 1 : 0]
          assert.ok(reported)
          const usage = { id: responseId, object: 'chat.completion.chunk', created: 1, model: 'fixture-model', choices: [], usage: reported }
          res.write('data: ' + JSON.stringify(usage) + '\n\n')
          sentUsage.push({ stream: requests.at(-1).body.stream, requestedUsage: requests.at(-1).body.stream_options?.include_usage ?? null, usage: reported,
            ...(recordLocalUsage && { responseId }) })
        }
        res.end('data: [DONE]\n\n')
      })
      await once(server.listen(0, '127.0.0.1'), 'listening')
      fixture = { requests, close: async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)) },
        ...reportUsage && { async usageEvidence() {
          const records = (await readFile(acpUsagePath, 'utf8')).trim().split('\n').map(line => JSON.parse(line))
          return { model: sentUsage, acp: records }
        } },
      }
      const home = join(root, 'codely-home')
      await mkdir(join(home, '.codely-cli'), { recursive: true })
      await writeFile(join(home, '.codely-cli', 'settings.json'), JSON.stringify({ selectedAuthType: 'openai' }))
      config = { command: 'codely', codelyHistory: true, permission: fileAccess === 'write' ? 'allow' : 'reject', args: ['--experimental-acp', '--no-upm', '--no-telemetry', '--no-auto-edit-memory',
        '--disable-next-speaker-check', '--no-agents', '--auth-type', 'openai', '--wire-api', 'chat',
        '--openai-base-url', `http://127.0.0.1:${server.address().port}/v1`, '--model', 'fixture-model', '--flash', 'fixture-model',
        '--approval-mode', fileAccess ? 'default' : 'plan', '--path-policy', 'strict'], env: { CUSTOM_AUTH: '1', HOME: home, OPENAI_API_KEY: 'loopback-fixture',
          CODELY_LITELLM_LOGGER_NO_EMIT: '1', DEV: 'true', HTTP_PROXY: 'http://127.0.0.1:1', HTTPS_PROXY: 'http://127.0.0.1:1', NO_PROXY: 'localhost,127.0.0.1' } }
      if (reportUsage) {
        config.command = process.execPath
        config.args.unshift(fileURLToPath(new URL('./taskboard-acp-usage.mjs', import.meta.url)), acpUsagePath)
        if (recordLocalUsage) config.env.DSH_FIXTURE_OBSERVE_REOPEN = '1'
        if (recordLocalUsage === 'crash') config.env.DSH_FIXTURE_KILL_CODELY_AFTER_CHUNK = '1'
        if (recordLocalUsage === 'logging') config.args.push('--openai-logging')
      }
    }
    await writeFile(overlay, JSON.stringify([{ insert: [{ id: 'native-product', name, config: { ...config, providerName: executor } }] }]))
    return { overlay, close: fixture.close, requests: fixture.requests, usageEvidence: fixture.usageEvidence, async waitForHeldRequest() {
      const signal = AbortSignal.timeout(20_000)
      while (fixture.requests.length < 2) await delay(20, undefined, { signal })
    }, confirmFileResult(expectedLine) {
      assert.equal(fixture.requests.length, 2)
      const { body } = fixture.requests[1]
      const result = executor === 'codex' ? body.input.findLast(entry => entry.type === 'function_call_output')?.output
        : body.messages.findLast(entry => entry.role === 'tool')?.content
      assert.ok(result, 'expected the native tool result in the next model request')
      const text = typeof result === 'string' ? result : JSON.stringify(result)
      if (fileAccess === 'deny') assert.match(text, /denied|reject|cancel|approval policy|not allowed|permission/i)
      else assert.doesNotMatch(text, /denied|reject|cancel|error|failed/i)
      if (expectedLine) assert.ok(text.includes(expectedLine), 'handoff file read returned: ' + text.slice(0, 400))
    }, confirmContinuation(feedback) {
      assert.equal(fixture.requests.length, 4)
      if (executor === 'codely') {
        const first = fixture.requests[0].body.messages.findLast(row => row.role === 'user')
        const rows = fixture.requests[3].body.messages
        const previous = rows.findIndex(row => row.role === 'user' && JSON.stringify(row.content) === JSON.stringify(first.content))
        const answer = rows.findIndex(row => row.role === 'assistant' && (typeof row.content === 'string'
          ? row.content === reports[0] : row.content?.some(part => part.text === reports[0])))
        const followup = rows.findLastIndex(row => row.role === 'user' && JSON.stringify(row.content).includes(feedback))
        assert.ok(previous >= 0 && answer > previous && followup > answer, 'missing ordered conversation or operator feedback')
        return
      }
      const input = fixture.requests[3].body.input
      assert.ok(input.some(item => item.role === 'assistant' && item.content.some(block => block.text === reports[0])))
      assert.ok(input.some(item => item.role === 'user' && item.content.some(block => block.text?.includes(feedback))))
    }, confirmRequests() {
      assert.deepEqual(fixture.requests.map(request => request.path), Array(3).fill(executor === 'codex' ? '/v1/responses' : '/v1/chat/completions'))
      assert.ok(fixture.requests.every(request => JSON.stringify(request.body).includes('Complete this task in the supplied workspace')))
    } }
  } catch (error) {
    await fixture?.close()
    throw error
  }
}

/** Read the real SDK inbox and turn outcome, with stable session and message identities. */
export async function nativeSession(root, id, inspectEvents) {
  const ctx = new Context()
  try {
    await ctx.plugin(JsonlSessionPersistence, { root: join(root, 'sessions', id, 'sessions') })
    const reader = await ctx.sessionPersistence.open(id, 'read')
    try {
      const { events } = await reader.read(0)
      if (inspectEvents) return inspectEvents(events)
      const header = { type: 'session', ...reader.header, id: '{{session:1}}', createdAt: 1, cwd: '{{cwd}}' }
      const messages = new Map()
      return [header, ...events.map(({ type, data }) => {
        if (type !== 'agent/inbox/spliced') return { type, data }
        return { type, data: { ...data, inserted: data.inserted.map(message => {
          if (!messages.has(message.id)) messages.set(message.id, '{{message:' + (messages.size + 1) + '}}')
          return { ...message, id: messages.get(message.id) }
        }) } }
      })]
    } finally { await reader.close() }
  } finally { await ctx.fiber.dispose() }
}
