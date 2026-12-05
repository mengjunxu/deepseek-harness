/** Read usage and identity metadata from the temporary Codely files owned by this probe. */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join, relative } from 'node:path'

/** Fingerprint protocol content without retaining the content itself. */
export function hashEvidence(value) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex')
}

/** Find numeric token counters without retaining prompt or assistant text. */
export function tokenFields(value) {
  const counters = {}
  const visit = (item, path) => {
    if (typeof item === 'number' && /tokens?/i.test(path)) counters[path] = item
    if (item && typeof item === 'object') {
      for (const [key, child] of Object.entries(item)) visit(child, path ? path + '.' + key : key)
    }
  }
  visit(value, '')
  return counters
}

/** Read the exact durable native session and only the fixture workspace's optional API logs. */
export async function inspectCodelyHistory(home, nativeId, workspace) {
  const store = join(home, '.codely-cli', 'tmp')
  const files = await readdir(store, { recursive: true, withFileTypes: true })
  const journals = files.filter(file => file.isFile() && file.name === nativeId + '.jsonl')
  assert.equal(journals.length, 1)
  const path = join(journals[0].parentPath, journals[0].name)
  const rows = (await readFile(path, 'utf8')).trim().split('\n').map(line => JSON.parse(line))
  const [header] = rows
  assert.equal(header.durableSessionId, nativeId)
  const logDir = join(workspace, 'logs', 'openai')
  let logs
  try { logs = await readdir(logDir) } catch (error) {
    if (error.code !== 'ENOENT') throw error
    logs = []
  }
  const openai = await Promise.all(logs.filter(name => name.startsWith('openai-') && name.endsWith('.json')).sort().map(async name => {
    const row = JSON.parse(await readFile(join(logDir, name), 'utf8'))
    return { file: name, hasError: Boolean(row.error), responseFields: Object.keys(row.response ?? {}),
      responseId: row.response?.id ?? row.response?.responseId, counters: tokenFields(row.response) }
  }))
  const messages = rows.filter(row => row.msg).map(({ seq, t, msg }) => ({
    seq, kind: t, id: msg.id, type: msg.type, apiRoundId: msg.apiRoundId,
    fields: Object.keys(msg), toolCalls: msg.toolCalls?.map(({id, name, status}) => ({ id, name, status })), contentHash: hashEvidence(msg.content ?? null), tokens: msg.tokens ?? null,
  }))
  return { journal: relative(home, path), durableSessionId: nativeId, version: header.v, recordKinds: [...new Set(rows.map(row => row.t))], lastSeq: rows.at(-1).seq, messages, openai }
}
