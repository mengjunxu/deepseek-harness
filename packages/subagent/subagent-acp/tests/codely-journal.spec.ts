import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, rename, rm, symlink, writeFile } from 'node:fs/promises'
import { homedir, platform, tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { readCodelyJournalUsage } from '../src/codely-journal.ts'

vi.mock('node:os', async (importOriginal) => {
  const os = await importOriginal<typeof import('node:os')>()
  return { ...os, platform: vi.fn(os.platform), homedir: vi.fn(os.homedir) }
})

const sessionId = '1c6e480a-60e5-4434-88bb-9dd965cfc8c9'
const range = { input: { id: 'input', text: 'question' }, replies: [{ id: 'reply', text: 'answer' }] }
const user = { id: 'input', type: 'user', content: 'question' }
const reply = { id: 'reply', type: 'gemini', content: 'answer', tokens: { input: 40, output: 2, total: 44 } }
const summary = { source: 'codely-journal', inputTokens: 40, outputTokens: 2, totalTokens: 44 }
const put = (msg: object) => ({ t: 'put', msg })
const homeKey = process.platform === 'win32' ? 'USERPROFILE' : 'HOME'
let home: string
let cwd: string
let projectHash: string
let path: string

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), 'codely-journal-'))
  cwd = join(home, 'workspace')
  projectHash = createHash('sha256').update(cwd).digest('hex')
  const directory = join(home, '.codely-cli', 'tmp', projectHash, 'chats')
  await mkdir(directory, { recursive: true })
  path = join(directory, `${sessionId}.jsonl`)
})

afterEach(async () => { await rm(home, { recursive: true, force: true }) })

async function save(rows: object[], header: object = {}) {
  const records = [{ t: 'header', v: 1, durableSessionId: sessionId, projectHash, ...header }, ...rows]
  await writeFile(path, records.map((record, seq) => JSON.stringify({ seq, ...record })).join('\n') + '\n')
}

function read(tools = new Map<string, 'completed' | 'failed'>()) {
  return readCodelyJournalUsage({ cwd, env: { [homeKey]: home } }, sessionId, range, tools, new AbortController().signal)
}

it('counts the final write for each ID and skips preceding messages rewritten during continuation', async () => {
  const prior = { ...reply, id: 'prior' }
  await save([put(prior), put(user), { t: 'del', msgId: prior.id }, put(prior), put({ ...reply, tokens: { input: 1, output: 1, total: 2 } }),
    { t: 'ckpt' }, put(reply), { t: 'handoff' }])
  expect(await read()).toEqual(summary)
})

it('counts a tool-only model response once when its terminal ACP tool ID agrees', async () => {
  const round = { ...reply, id: 'tool-round', content: '' }
  await save([put(user), put(round), put({ ...round, toolCalls: [{ id: 'call', status: 'success' }] }), put(reply)])
  expect(await read(new Map([['call', 'completed']]))).toEqual({ source: 'codely-journal', inputTokens: 80, outputTokens: 4, totalTokens: 88 })
  expect(await read()).toBeUndefined()
  await save([put(user), put(reply), put({ ...reply, toolCalls: [{ id: 'call', status: 'error' }] })])
  expect(await read(new Map([['call', 'failed']]))).toEqual(summary)
})

it.each([
  ['foreign input', [put({ ...user, content: 'other' }), put(reply)]],
  ['foreign reply', [put(user), put({ ...reply, content: 'other' })]],
  ['missing boundary reply', [put(user)]],
  ['missing counts', [put(user), put({ ...reply, tokens: null })]],
  ['negative counts', [put(user), put({ ...reply, tokens: { ...reply.tokens, total: -1 } })]],
  ['additional input', [put(user), put({ ...user, id: 'other' }), put(reply)]],
  ['additional model response', [put(user), put(reply), put({ ...reply, id: 'extra' })]],
  ['deleted reply', [put(user), put(reply), { t: 'del', msgId: reply.id }]],
  ['deleted input', [{ t: 'del', msgId: user.id }, put(user), put(reply)]],
  ['unknown deletion', [put(user), { t: 'del', msgId: 'unseen' }, put(reply)]],
  ['changed role', [put(user), put({ ...user, type: 'gemini' }), put(reply)]],
  ['malformed tool list', [put(user), put({ ...reply, toolCalls: {} })]],
  ['malformed tool ID', [put(user), put({ ...reply, toolCalls: [{ id: 5 }] })]],
  ['reordered writes', [put(user), { ...put(reply), seq: 1 }]],
  ['sequence gap', [put(user), { ...put(reply), seq: 3 }]],
  ['malformed sequence', [{ ...put(user), seq: -1 }, put(reply)]],
  ['unsupported write', [put(user), { t: 'other' }, put(reply)]],
])('omits usage for %s', async (_case, writes) => {
  await save(writes)
  expect(await read()).toBeUndefined()
})

it('omits usage when the sum overflows safe integer precision', async () => {
  const extra = { ...reply, id: 'extra', content: '', tokens: { ...reply.tokens, total: Number.MAX_SAFE_INTEGER },
    toolCalls: [{ id: 'call', status: 'success' }] }
  await save([put(user), put(extra), put(reply)])
  expect(await read(new Map([['call', 'completed']]))).toBeUndefined()
})

it('uses the child home override or the OS home for the exact session UUID', async () => {
  await save([put(user), put(reply)])
  const signal = new AbortController().signal
  vi.mocked(platform).mockReturnValueOnce('win32')
  expect(await readCodelyJournalUsage({ cwd, env: { USERPROFILE: home } }, sessionId, range, new Map(), signal)).toEqual(summary)
  vi.mocked(homedir).mockReturnValueOnce(home)
  expect(await readCodelyJournalUsage({ cwd, env: {} }, sessionId, range, new Map(), signal)).toEqual(summary)
  expect(await readCodelyJournalUsage({ cwd, env: { [homeKey]: '' } }, sessionId, range, new Map(), signal)).toBeUndefined()
  expect(await readCodelyJournalUsage({ cwd, env: { [homeKey]: home } }, '../foreign', range, new Map(), signal)).toBeUndefined()
  expect(await readCodelyJournalUsage({ cwd, env: { [homeKey]: home } }, sessionId, { ...range, replies: [] }, new Map(), signal))
    .toBeUndefined()
})

it.each([{ v: 2 }, { durableSessionId: 'foreign' }, { projectHash: 'foreign' }])('rejects a different journal header %j', async (header) => {
  await save([put(user), put(reply)], header)
  expect(await read()).toBeUndefined()
})

it('omits usage for an absent or truncated journal', async () => {
  expect(await read()).toBeUndefined()
  await save([put(user), put(reply)])
  await writeFile(path, '{"seq":3', { flag: 'a' })
  expect(await read()).toBeUndefined()
})

it.skipIf(process.platform === 'win32')('does not read a journal symlink', async () => {
  await save([put(user), put(reply)])
  const target = join(home, 'other.jsonl')
  await rename(path, target)
  await symlink(target, path)
  expect(await read()).toBeUndefined()
})

it('omits usage when the journal path is a directory', async () => {
  await mkdir(path)
  expect(await read()).toBeUndefined()
})
