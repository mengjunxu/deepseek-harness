/** Boot the shipped Web profile twice against a private test home, using its ordinary browser session. */
import assert from 'node:assert/strict'
import { execFile, spawn } from 'node:child_process'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { copyFile, cp, mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, stat, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { promisify } from 'node:util'
import { constants as zstdOptions, zstdCompressSync, zstdDecompressSync } from 'node:zlib'

const prDelivery = process.argv.includes('--pr-delivery')
const addReceipt = process.argv.includes('--pr-receipt')
const prInput = prDelivery ? process.argv[process.argv.indexOf('--pr-delivery') + 1] : null
const evidenceParent = process.env.TBOARD_EVIDENCE_PARENT
if (prDelivery) assert.ok(prInput && isAbsolute(prInput) && evidenceParent && isAbsolute(evidenceParent), 'supply source checkout and evidence parent')
const root = addReceipt ? await realpath(process.argv[process.argv.indexOf('--pr-receipt') + 1])
  : await mkdtemp(join(prDelivery ? evidenceParent : tmpdir(), 'web-taskboard-'))
const projectRoot = join(root, 'project')
const installedCliIndex = process.argv.indexOf('--installed-cli')
const cli = installedCliIndex === -1 ? fileURLToPath(new URL('../../../cli/lib/bin.js', import.meta.url)) : process.argv[installedCliIndex + 1]
assert.ok(cli && isAbsolute(cli), 'expected an absolute dsh CLI path')
const upgradeIndex = process.argv.indexOf('--upgrade-from')
const previousCli = upgradeIndex === -1 ? undefined : process.argv[upgradeIndex + 1]
if (upgradeIndex !== -1) assert.ok(previousCli && isAbsolute(previousCli), 'expected an absolute previous dsh CLI path')
const pickerSource = fileURLToPath(new URL('../pin-browse-picker.overlay.yml', import.meta.url))
const picker = installedCliIndex !== -1 || previousCli ? join(root, 'pin-browse-picker.overlay.yml') : pickerSource
const database = join(root, 'home', 'taskboard', 'tasks.sqlite')

const executionPatch = join(root, 'execution.yml')
const lostReceipt = process.argv.includes('--lost-sdk-ack')
const dispatchSession = new URL(lostReceipt ? '../../../../snapshots/sdk/taskboard-milestone/session.v4.jsonl'
  : '../../../../snapshots/sdk/taskboard-dispatch/session.v4.jsonl', import.meta.url)
const dispatch = process.argv.includes('--dispatch') || lostReceipt
const dispatchRelease = Promise.withResolvers()
const parallelCrash = process.argv.includes('--parallel-crash')
const parallel = parallelCrash || process.argv.includes('--parallel')
const bothModels = Promise.withResolvers()
const denied = process.argv.includes('--permission-failure')
const resumeCompacted = process.argv.includes('--resume-compacted')
const runUsageProbe = process.argv.includes('--run-usage')
let usageReplay
const resume = process.argv.includes('--resume') || resumeCompacted || runUsageProbe
const priorContext = 'Prior-only material for the resumed Run.'
const compactedContext = 'The previous Run completed with the original input.'
const hostCrashLostReceipt = process.argv.includes('--host-crash-lost-receipt')
const hostCrashBeforeReceipt = process.argv.includes('--host-crash-before-receipt')
const hostCrash = process.argv.includes('--host-crash') || hostCrashLostReceipt
const crashTaskGoal = 'Keep a detached process after the Host crashes'
const windowsScopeLegacy = process.argv.includes('--windows-job-legacy')
const windowsScopeForeign = process.argv.includes('--windows-job-foreign')
const windowsScopeMissingProof = process.argv.includes('--windows-job-missing-proof')
const windowsScopeUnverified = windowsScopeLegacy || windowsScopeForeign || windowsScopeMissingProof
const windowsJobCrash = process.argv.includes('--windows-job-crash') || windowsScopeUnverified
const windowsLostReceipt = windowsJobCrash && !windowsScopeUnverified
const successorGoal = 'Start once the Windows Job is gone'
const hasNativeScope = process.platform === 'darwin' || process.platform === 'win32'
let windowsMembers = []
let windowsMembersAtSuccessor
if (windowsJobCrash) assert.equal(process.platform, 'win32')
const liveTurnOwnership = process.argv.includes('--live-turn-ownership')
const runTurnGoal = 'Verify the Taskboard turn result'
const earlierTurnGoal = 'Earlier SDK input'
const forceTimeout = process.argv.includes('--force-stop-timeout')
const scriptScope = process.argv.includes('--script-scope')
const macosScope = process.argv.includes('--macos-scope') || hostCrash || forceTimeout || scriptScope
const interactionProbe = process.argv.includes('--interactions')
const disconnectProbe = process.argv.includes('--disconnect-sdk')
const taskBudgetProbe = process.argv.includes('--task-budget')
const interruptedSwitch = process.argv.includes('--native-stop-switch')
const successorReply = interruptedSwitch ? Promise.withResolvers() : undefined
const handoffLine = interruptedSwitch ? 'handoff-' + randomUUID() : undefined
const defaultPreference = process.argv.includes('--native-default')
const missingPreference = process.argv.includes('--native-default-unavailable')
const nativeSwitch = process.argv.includes('--native-switch')
const codelyMultiUsage = process.argv.includes('--codely-local-usage-multi')
const codelyCrashUsage = process.argv.includes('--codely-local-usage-crash')
const codelyBackupUsage = process.argv.includes('--codely-local-usage-backup')
const codelyLocalUsage = codelyMultiUsage ? 'multi'
  : codelyCrashUsage ? 'crash'
    : codelyBackupUsage ? 'backup'
      : process.argv.includes('--codely-local-usage-logging') ? 'logging' : process.argv.includes('--codely-local-usage')
const codelyUsageProbe = codelyLocalUsage || process.argv.includes('--codely-reported-usage')
const nativeExecutor = defaultPreference || nativeSwitch || process.argv.includes('--native-codex') ? 'codex' : (codelyUsageProbe || process.argv.includes('--native-codely')) ? 'codely' : undefined
const nativeFileAccess = process.argv.includes('--native-file-write') ? 'write' : process.argv.includes('--native-file-deny') ? 'deny' : undefined
if (nativeFileAccess && !nativeExecutor) throw new Error('native file evidence requires a selected executor')
const nativeFileWorkspace = nativeFileAccess ? Promise.withResolvers() : undefined
let native
const nextExecutor = nativeExecutor === 'codex' ? 'codely' : 'codex'
let nextNative
const milestoneProbe = process.argv.includes('--milestone-plan')
const taskToolsProbe = process.argv.includes('--task-tools')
const backupProbe = process.argv.includes('--backup')
const deliveryProbe = process.argv.includes('--delivery') || backupProbe
const reviewedNotes = backupProbe ? 'reviewed work \n' : 'reviewed work\n'
const browserProbe = process.argv.includes('--browser')
const customManager = process.argv.includes('--custom-pnpm') ? 'pnpm' : process.argv.includes('--custom-npm') ? 'npm' : undefined
const customScript = customManager && { manager: customManager, name: 'verify:notes' }
const noModelReview = process.argv.includes('--no-model-review') || customManager === 'pnpm'
const reviewedRepair = process.argv.includes('--reviewed-repair')
const repairFeedback = 'Correct the notes and verify the project build before resubmitting.'
const coverageReviewProbe = process.argv.includes('--coverage-review') || reviewedRepair
const reviewRequests = []
let pendingReviewArchive
const browserRunProbe = process.argv.includes('--browser-run') || Boolean(customScript) || noModelReview || coverageReviewProbe
const projectMemoryProbe = process.argv.includes('--project-memory')
const runContextProbe = process.argv.includes('--run-context')
const perfProbe = process.argv.includes('--performance')
const failedRecovery = process.argv.includes('--failed-recovery')
const failedRetryProbe = process.argv.includes('--failed-retry') || failedRecovery
const deploymentProbe = process.argv.includes('--deployment-config')
const sdkPatchChange = process.argv.includes('--sdk-patch-change')
const openaiDeployment = process.argv.includes('--openai-deployment') || sdkPatchChange
const openaiRequests = []
const openaiFixtureCredential = 'fixture-' + randomUUID()
const faultMarker = join(root, 'failed-receipt')
const scopeToolPath = join(projectRoot, 'taskboard-scope-tool.mjs')

async function boot(enableStart = false, home = join(root, 'home'), env = {}, binary = cli) {
  const patches = enableStart ? ['--patch', executionPatch] : []
  const child = spawn(process.execPath, [binary, '--profile', 'web', '--patch', picker, ...patches, '--no-open', '--port', '0'], {
    cwd: projectRoot, env: { HOME: root, PATH: process.env.PATH, DSH_HOME: home, DSH_AGENTS_HOME: join(root, 'agents'), DSH_TELEMETRY_DISABLED: '1',
      ...(coverageReviewProbe && { TASKBOARD_REVIEW_TEST_KEY: 'review-fixture-key' }), ...env,
    },
    stdio: ['pipe', 'pipe', 'pipe'],
  })
  const exited = once(child, 'exit')
  const ready = Promise.withResolvers()
  let logs = ''
  const collect = data => {
    logs += data.toString()
    const url = logs.match(/https?:\/\/(?:127\.0\.0\.1|localhost):\d+\/[^\s]*[?&]token=[a-zA-Z0-9_-]+/)?.[0]
    if (url) ready.resolve(url)
  }
  child.stdout.on('data', collect)
  child.stderr.on('data', collect)
  const stop = async () => {
    child.stdin.end()
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM')
    await exited
  }
  const diagnostic = () => logs.replace(/([?&]token=)[^\s]+/g, '$1[redacted]').slice(-1500)
  const timer = setTimeout(() => ready.reject(Error('startup timeout ' + diagnostic())), 30000)
  try {
    const url = await Promise.race([ready.promise, exited.then(() => { throw Error('early exit ' + diagnostic()) })])
    const response = await fetch(url, { redirect: 'manual' })
    const cookie = response.headers.get('set-cookie')?.split(';', 1)[0]
    assert.ok(cookie, 'missing browser session')
    async function rpc(method, args) {
      const endpoint = 'taskboard/' + method
      const r = await fetch(new URL('/api/' + endpoint, url), { method: 'POST', headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({ type: 'client-request', rpcId: randomUUID(), method: endpoint, payload: { args } }) })
      const frame = await r.json()
      if (!frame.result?.ok) {
        const error = frame.result?.error
        throw Error(method + ': ' + JSON.stringify(error) + (error?.code === 'gateway/service-unavailable' ? '\n' + diagnostic() : ''))
      }
      return frame.result.value
    }
    const crash = async () => {
      assert.ok(child.kill('SIGKILL'))
      assert.deepEqual(await exited, [null, 'SIGKILL'])
    }
    return { rpc, stop, crash, url, cookie, diagnostic }
  } catch (error) {
    await stop()
    throw error
  } finally { clearTimeout(timer) }
}

async function pollRun(rpc, projectId, taskId, predicate) {
  // A native Run starts both the SDK runtime and a second product process.
  const deadline = AbortSignal.timeout(nativeExecutor ? 60_000 : 15_000)
  while (true) {
    const { runs } = await rpc('detail', { projectId, taskId })
    const run = runs.at(-1)
    if (run && predicate(run)) return run
    if (deadline.aborted) throw Error('Run wait timed out: ' + JSON.stringify(run && {
      state: run.state, control: run.control, stopFailure: run.stopFailure, launchFailure: run.launchFailure, event: run.lastEvent?.type,
    }))
    await delay(20)
  }
}

async function createStartRequest(rpc, projectId, confirmation, description, title = 'Dispatch fixture', constraints, riskLevel, workflow) {
  const taskId = randomUUID()
  const requirements = { title, description, ...(constraints && { constraints }), ...(riskLevel && { riskLevel }), ...(workflow && { workflow }), acceptance: ['Record a receipt'], priority: 'normal', labels: [] }
  await rpc('createTask', { request: { commandId: randomUUID(), projectId, taskId, expectedVersion: 0, requirements } })
  await rpc('planTask', { request: { commandId: randomUUID(), projectId, taskId, expectedVersion: 1 } })
  return { commandId: randomUUID(), projectId, taskId, expectedVersion: 2, confirmation, previousRun: null, materials: [] }
}

async function verifyActivityCursor(projectId, confirmation) {
  const first = await createStartRequest(server.rpc, projectId, confirmation, 'Read task activity')
  const { taskId } = first
  const page = (cursor, limit) => server.rpc('activityPage', { projectId, taskId, cursor, limit })
  const initial = await page(null, 1)
  assert.deepEqual(initial.activity.map(entry => entry.action), ['created'])
  assert.equal(initial.hasMore, true)
  const comment = { projectId, taskId, commandId: randomUUID(), expectedVersion: first.expectedVersion, text: 'Between pages' }
  const written = await server.rpc('comment', { request: comment })
  assert.deepEqual(await server.rpc('comment', { request: comment }), written)
  const second = await page(initial.cursor, 2)
  assert.deepEqual(second.activity.map(entry => entry.action), ['planned', 'commented'])
  assert.equal(second.hasMore, false)
  const scope = { projectId, taskId }
  const detail = await server.rpc('detail', scope)
  assert.deepEqual([...initial.activity, ...second.activity], detail.activity)
  assert.ok(second.activity.every(entry => !Object.hasOwn(entry, 'fingerprint')))
  const empty = { activity: [], cursor: second.cursor, hasMore: false }
  assert.deepEqual(await page(second.cursor, 2), empty)
  await server.stop()
  server = await boot(true)
  assert.deepEqual(await page(initial.cursor, 2), second)
  assert.deepEqual(await page(second.cursor, 2), empty)
  const queued = await server.rpc('startRun', { request: { ...first, expectedVersion: written.version } })
  const delta = await page(second.cursor, 1)
  assert.deepEqual(delta.activity.map(entry => [entry.commandId, entry.runId, entry.action]), [[first.commandId, queued.runId, 'run-requested']])
  assert.equal(delta.hasMore, false)
  assert.equal(await server.rpc('activityPage', { ...scope, projectId: randomUUID(), cursor: null, limit: 1 }), null)
  const other = await createStartRequest(server.rpc, projectId, confirmation, 'Another history')
  await assert.rejects(server.rpc('activityPage', { projectId, taskId: other.taskId, cursor: initial.cursor, limit: 1 }), /cursor does not match/)
  for (const cursor of [{ ...second.cursor, position: 1 }, { ...second.cursor, commandId: randomUUID() }]) {
    await assert.rejects(page(cursor, 1), /cursor does not match/)
  }
  for (const limit of [0, -1, 1.5]) await assert.rejects(page(null, limit))
  const archive = await server.rpc('exportBackup', {})
  await server.stop()
  server = await boot(true, join(root, 'restored-cursor-home'))
  const restored = await server.rpc('restoreBackup', { archive })
  assert.equal(restored.canceledQueuedRuns, 1)
  const change = await page(delta.cursor, 1)
  assert.deepEqual(change.activity.map(entry => [entry.runId, entry.action]), [[queued.runId, 'run-canceled']])
  assert.deepEqual(await page(change.cursor, 1), { activity: [], cursor: change.cursor, hasMore: false })
  return { actions: detail.activity.length + delta.activity.length, restartedAtSavedCursor: true, restoredAtSavedCursor: true, runLinked: true }
}

async function waitForPidFile(file, signal) {
  for (;;) {
    try {
      const pid = Number(await readFile(join(projectRoot, file), 'utf8'))
      if (Number.isSafeInteger(pid) && pid > 1) return pid
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
    await delay(20, undefined, { signal })
  }
}

async function waitForFaultMarker(signal) {
  for (;;) {
    try {
      return await readFile(faultMarker, 'utf8')
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
    await delay(20, undefined, { signal })
  }
}

function processAlive(pid) {
  try { process.kill(pid, 0); return true } catch (error) {
    if (error.code === 'ESRCH') return false
    throw error
  }
}

async function findSdkAncestor(pid) {
  const ps = promisify(execFile)
  while (pid > 1) {
    const { stdout } = await ps('/bin/ps', ['-p', String(pid), '-o', 'ppid=,args='])
    if (/ --profile sdk(?: |$)/.test(stdout.trim())) return pid
    pid = Number(stdout.trim().split(/\s+/, 1)[0])
  }
  throw new Error('fixture tool has no SDK ancestor')
}

function parallelEvidence(projectId, runs) {
  if (!process.argv.includes('--evidence')) return {}
  return { projectId, runs: runs.map(run => ({
    runId: run.runId, sessionId: run.sessionId, workspace: run.workspace, state: run.state, control: run.control,
    connection: run.connection, inputAttemptedAt: run.inputAttemptedAt, receipt: run.receipt, endReason: run.endReason,
  })) }
}

async function verifyParallelCrash(projectId) {
  const tasks = []
  for (const description of ['G3 first interrupted input', 'G3 second interrupted input', 'G3 waiting input']) {
    const task = await createStartRequest(server.rpc, projectId, null, description)
    await server.rpc('startRun', { request: task })
    tasks.push({ ...task, description })
  }
  await Promise.race([bothModels.promise, delay(15_000, undefined, { ref: false }).then(() => { throw Error('two SDKs did not reach the model') })])
  for (const task of tasks.slice(0, 2)) await pollRun(server.rpc, projectId, task.taskId, run => run.state === 'running' && run.receipt)
  const queued = await pollRun(server.rpc, projectId, tasks[2].taskId, run => run.state === 'queued')
  assert.equal(queued.inputAttemptedAt, null)
  await server.crash()
  server = undefined
  dispatchRelease.resolve()
  server = await boot(true)
  const runs = await Promise.all(tasks.map(task => pollRun(server.rpc, projectId, task.taskId,
    run => ['interrupted', 'finished', 'failed'].includes(run.state))))
  for (const [index, task] of tasks.entries()) {
    assert.ok(runs[index].receipt)
    assert.equal(modelRequests.filter(body => body.includes(task.description)).length, 1)
  }
  assert.equal(new Set(runs.map(run => run.sessionId)).size, 3)
  assert.equal(runs[2].state, 'finished')
  assert.equal(JSON.parse(await server.rpc('exportBackup', {})).payload.runs.length, 3)
  return { recoveredActiveScopes: 2, resumedQueue: true, distinctInputs: 3, duplicateInputs: 0, ...parallelEvidence(projectId, runs) }
}

async function verifyParallel(projectId, confirmation) {
  const rpc = server.rpc
  const start = request => rpc('startRun', { request })
  const detail = taskId => rpc('detail', { projectId, taskId })
  const parent = await createStartRequest(rpc, projectId, confirmation, 'G3 prerequisite evidence')
  const dependent = await createStartRequest(rpc, projectId, null, 'G3 authorized dependent', 'Dependent card')
  const peer = await createStartRequest(rpc, projectId, null, 'G3 independent session', 'Independent card')
  for (const [action, request] of [
    ['startRun', { ...dependent, whenReady: true }],
    ['setRelations', { commandId: randomUUID(), projectId, taskId: dependent.taskId, expectedVersion: 2,
      relations: { parent: parent.taskId, blockers: [parent.taskId] } }],
  ]) {
    const method = 'taskboard/' + action
    const response = await fetch(new URL('/api/' + method, server.url), { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ type: 'client-request', rpcId: randomUUID(), method, payload: { args: { request } } }) })
    assert.ok([401, 403].includes(response.status))
    await response.body?.cancel()
  }
  const { authorizeDependentRun } = await import('./taskboard-browser.mjs')
  await authorizeDependentRun(server.url, server.cookie, parent.taskId)
  const saved = await detail(dependent.taskId)
  assert.deepEqual(saved.task.relations, { parent: parent.taskId, blockers: [parent.taskId] })
  assert.deepEqual(saved.runs.map(run => [run.state, run.whenReady, run.inputAttemptedAt]), [['queued', true, null]])
  assert.equal(saved.runs[0].authorization.scope, 'when-ready-once')
  assert.equal(saved.runs[0].authorization.routeSelection, 'operator-confirmed')
  const snapshot = JSON.parse(await rpc('exportBackup', {}))
  const savedCommand = snapshot.payload.runs.find(run => run.admission.runId === saved.runs[0].runId)
  const confirmedInput = savedCommand.admission.confirmedInput?.digest
  assert.ok(confirmedInput)
  const linked = { ...dependent, confirmedRoute: saved.runs[0].route, commandId: saved.runs[0].runId,
    expectedVersion: 3, whenReady: true, mode: 'fresh', confirmedInput }
  assert.equal((await start(linked)).runId, saved.runs[0].runId)
  await assert.rejects(start({ ...linked, confirmedInput: undefined }), /command identity reused with different input/)
  const nested = join(projectRoot, 'component')
  const alias = join(root, 'component-alias')
  await mkdir(nested)
  await symlink(nested, alias, 'dir')
  const aliasedProject = randomUUID()
  const registered = await rpc('createProject', { request: { commandId: randomUUID(), expectedVersion: 0,
    project: { id: aliasedProject, title: 'Shared checkout', root: alias } } })
  const nestedConfirmation = await rpc('inspectProject', { projectId: aliasedProject })
  assert.equal(registered.root, await realpath(nested))
  assert.equal(nestedConfirmation.repository, confirmation.repository)
  const conflict = await createStartRequest(rpc, aliasedProject, nestedConfirmation, 'Wait for the original checkout')
  const conflictDetail = () => rpc('detail', { projectId: aliasedProject, taskId: conflict.taskId })
  const one = await start(parent)
  await pollRun(rpc, projectId, parent.taskId, run => run.state === 'running' && run.receipt)
  const conflictReceipt = await start(conflict)
  const two = await start(peer)
  await Promise.race([bothModels.promise, delay(15_000, undefined, { ref: false }).then(() => { throw Error('two SDKs did not reach the model') })])
  const [a, b] = await Promise.all([parent, peer].map(task => pollRun(rpc, projectId, task.taskId, run => run.state === 'running')))
  assert.notEqual(a.sessionId, b.sessionId)
  assert.notEqual(a.workspace, b.workspace)
  assert.equal(modelRequests.length, 2)
  assert.equal((await detail(dependent.taskId)).runs[0].inputAttemptedAt, null)
  await rpc('stopRun', { request: { commandId: randomUUID(), projectId, taskId: peer.taskId,
    expectedVersion: (await detail(peer.taskId)).task.version, runId: two.runId, force: false } })
  await pollRun(rpc, projectId, peer.taskId, run => run.state === 'interrupted')
  assert.equal((await detail(parent.taskId)).runs[0].state, 'running')
  const [waiting] = (await conflictDetail()).runs
  assert.equal(waiting.state, 'queued')
  assert.equal(waiting.inputAttemptedAt, null)
  assert.equal(waiting.receipt, null)
  dispatchRelease.resolve()
  await pollRun(rpc, projectId, parent.taskId, run => run.state === 'finished')
  const { task, deliveries: [delivery] } = await detail(parent.taskId)
  assert.equal(task.status, 'in_review')
  assert.equal(delivery.runId, one.runId)
  const admitted = await pollRun(rpc, aliasedProject, conflict.taskId, run => run.state === 'finished')
  assert.equal(admitted.runId, conflictReceipt.runId)
  assert.equal(admitted.workspace, registered.root)
  assert.ok(admitted.receipt)
  assert.equal(modelRequests.filter(body => body.includes('Wait for the original checkout')).length, 1)
  assert.equal((await detail(dependent.taskId)).runs[0].state, 'queued')
  await rpc('reviewDelivery', { request: { commandId: randomUUID(), projectId, taskId: task.id, expectedVersion: task.version,
    deliveryId: delivery.id, revision: delivery.revision, deliveryVersion: delivery.version, snapshot: delivery.snapshot,
    verdict: 'accept', feedback: '', waivers: [] } })
  const claimed = await pollRun(rpc, projectId, dependent.taskId, run => run.state === 'finished')
  assert.ok(claimed.receipt)
  assert.equal(claimed.runId, saved.runs[0].runId)
  assert.equal(new Set([claimed.sessionId, a.sessionId, b.sessionId]).size, 3)
  const stoppedPeer = (await detail(peer.taskId)).runs[0]
  assert.equal(stoppedPeer.runId, two.runId)
  const backup = JSON.parse(await rpc('exportBackup', {}))
  assert.equal(backup.payload.runs.length, 4)
  await server.stop()
  server = await boot(true)
  const reopened = await server.rpc('detail', { projectId, taskId: dependent.taskId })
  assert.deepEqual(reopened.runs, [claimed])
  assert.deepEqual(reopened.task.relations, saved.task.relations)
  assert.equal(modelRequests.filter(body => body.includes('G3 authorized dependent')).length, 1)
  return { overlappingSdkRuns: 2, distinctSessions: new Set([claimed, a, b, admitted].map(run => run.sessionId)).size,
    aliasedWorkspaceWaited: true, authorizedClaims: 1, isolatedStop: true, anonymousWritesDenied: true, waitedForHumanAcceptance: true, restartPreservedHistory: true,
    ...parallelEvidence(projectId, [(await server.rpc('detail', { projectId, taskId: parent.taskId })).runs[0], stoppedPeer, claimed]),
    ...(process.argv.includes('--evidence') && { sharedCheckout: parallelEvidence(aliasedProject, [admitted]) }) }
}

function parallelTool(body) {
  if (!body.includes('G3 prerequisite evidence')) return
  const blocks = JSON.parse(body).messages.flatMap(message => Array.isArray(message.content) ? message.content : [])
  if (blocks.some(block => block.name === 'taskboard_submit_delivery')) return
  const read = blocks.find(block => block.name === 'taskboard_read')
  if (!read) return { name: 'taskboard_read', input: {} }
  const { version, acceptance } = taskToolResult(body, read.id.slice('taskboard-'.length))
  return { name: 'taskboard_submit_delivery', input: { expected_version: version, summary: 'Prerequisite verified',
    files: [], changes: [], unfinished: [], knownIssues: [], verification: [{ criterion: acceptance[0], status: 'passed', evidence: 'Receipt observed' }] } }
}

async function verifyMacosScope(rpc, projectId, confirmation) {
  const first = await createStartRequest(rpc, projectId, confirmation, 'Keep the detached fixture member running')
  const next = await createStartRequest(rpc, projectId, confirmation, 'Start after the process scope is empty')
  if (scriptScope) { first.confirmedScript = 'test'; next.confirmedScript = 'test' }
  const deadline = AbortSignal.timeout(15_000)
  const firstRun = await rpc('startRun', { request: first })
  const nextRun = await rpc('startRun', { request: next })
  const member = await waitForPidFile('scope-member.pid', deadline)
  const sdk = await findSdkAncestor(await waitForPidFile('scope-tool.pid', deadline))
  await pollRun(rpc, projectId, first.taskId, run => run.receipt !== null)
  const { task } = await rpc('detail', { projectId, taskId: first.taskId })
  assert.ok(processAlive(sdk))
  assert.ok(processAlive(member))
  const stopping = rpc('stopRun', { request: {
    commandId: randomUUID(), projectId, taskId: first.taskId, runId: firstRun.runId, expectedVersion: task.version, force: false,
  } })
  let retainedAfterForce = false
  try {
    while (processAlive(sdk)) await delay(20, undefined, { signal: deadline })
    assert.ok(processAlive(member), 'the independently detached tool process must survive SDK root exit')
    const { runs: [blocked] } = await rpc('detail', { projectId, taskId: next.taskId })
    assert.equal(blocked.state, 'queued')
    assert.equal(blocked.inputAttemptedAt, null)
    const { runs: [held] } = await rpc('detail', { projectId, taskId: first.taskId })
    assert.equal(held.control, 'stop_requested')
    if (forceTimeout) {
      await stopping
      const pending = await rpc('detail', { projectId, taskId: first.taskId })
      assert.equal(pending.runs[0].stopFailure, 'deadline')
      await rpc('stopRun', { request: {
        commandId: randomUUID(), projectId, taskId: first.taskId, runId: firstRun.runId, expectedVersion: pending.task.version, force: true,
      } })
      const forced = await rpc('detail', { projectId, taskId: first.taskId })
      assert.equal(forced.runs[0].stopFailure, 'deadline')
      assert.equal(forced.runs[0].state, 'running')
      assert.ok(processAlive(member))
      const { runs: [stillQueued] } = await rpc('detail', { projectId, taskId: next.taskId })
      assert.equal(stillQueued.inputAttemptedAt, null)
      assert.equal(stillQueued.state, 'queued')
      const source = await readFile(scopeToolPath, 'utf8')
      assert.match(source, /Keep one tool descendant alive/)
      retainedAfterForce = true
    }
  } finally {
    await writeFile(join(projectRoot, 'scope-release'), '')
    await stopping
  }
  if (forceTimeout) {
    while (processAlive(member)) await delay(20, undefined, { signal: deadline })
    await rpc('recheckRunStop', { projectId, taskId: first.taskId, runId: firstRun.runId })
  }
  assert.equal(processAlive(member), false)
  const { runs: [stopped], deliveries } = await rpc('detail', { projectId, taskId: first.taskId })
  assert.deepEqual(deliveries, [])
  assert.equal(stopped.state, 'interrupted')
  assert.equal(stopped.stopFailure, null)
  const nextStarted = await pollRun(rpc, projectId, next.taskId, run => run.runId === nextRun.runId && run.receipt !== null)
  assert.ok(nextStarted.receipt)
  await pollRun(rpc, projectId, next.taskId, run => run.state === 'finished')
  return { sdkExitedFirst: true, detachedMemberHeldLease: true, ranNextAfterScopeExit: true,
    ...forceTimeout && { retainedAfterForce, workspacePreserved: true } }
}

async function verifyHostCrash(projectId, confirmation) {
  const { rpc } = server
  const first = await createStartRequest(rpc, projectId, confirmation, crashTaskGoal)
  const next = await createStartRequest(rpc, projectId, confirmation, 'Start once the old scope is empty')
  const admitted = await rpc('startRun', { request: first })
  const queued = await rpc('startRun', { request: next })
  const deadline = AbortSignal.timeout(25_000)
  const member = await waitForPidFile('scope-member.pid', deadline)
  const writer = await waitForPidFile('scope-tool.pid', deadline)
  const sdk = await findSdkAncestor(writer)
  const writes = () => readFile(join(projectRoot, 'scope-writes.log'), 'utf8')
  assert.equal(await writes(), writer + '\n')
  const receipt = hostCrashLostReceipt ? await waitForFaultMarker(deadline)
    : (await pollRun(rpc, projectId, first.taskId, run => run.receipt !== null)).receipt
  if (hostCrashLostReceipt) {
    const { runs: [preparing] } = await rpc('detail', { projectId, taskId: first.taskId })
    assert.ok(preparing.inputAttemptedAt)
    assert.equal(preparing.receipt, null)
  }
  await server.crash()
  server = await boot(true)
  try {
    while (processAlive(sdk)) await delay(20, undefined, { signal: deadline })
    await pollRun(server.rpc, projectId, first.taskId, run => run.connection === 'suspect')
    assert.ok(processAlive(member), 'detached process must still be alive after the Web Host and SDK exit')
    const replays = await Promise.all([first, next, next].map(request => server.rpc('startRun', { request })))
    assert.deepEqual(replays, [admitted, queued, queued])
    await assert.rejects(server.rpc('startRun', { request: { ...next, confirmation: null } }), /command identity reused with different input/)
    await assert.rejects(server.rpc('startRun', { request: { ...next, commandId: randomUUID() } }), /task version conflict/)
    const { runs: [waiting] } = await server.rpc('detail', { projectId, taskId: next.taskId })
    assert.equal(waiting.state, 'queued')
    assert.equal(waiting.inputAttemptedAt, null)
    assert.equal(modelRequests.length, 1)
  } finally {
    await writeFile(join(projectRoot, 'scope-release'), '')
  }
  const stopped = await pollRun(server.rpc, projectId, first.taskId, run => run.state === 'interrupted')
  assert.equal(stopped.receipt, receipt)
  assert.equal(processAlive(member), false)
  const started = await pollRun(server.rpc, projectId, next.taskId, run => run.runId === queued.runId && run.state === 'finished')
  assert.ok(started.receipt)
  for (const [request, admission] of [[first, admitted], [next, queued]]) {
    assert.deepEqual(await server.rpc('startRun', { request }), admission)
    const detail = await server.rpc('detail', { projectId, taskId: request.taskId })
    assert.deepEqual(detail.runs.map(run => run.runId), [admission.runId])
    assert.deepEqual(detail.activity.filter(entry => entry.action === 'run-requested').map(entry => entry.commandId), [request.commandId])
  }
  assert.equal(modelRequests.length, 2)
  assert.equal(await writes(), writer + '\n')
  return { hostCrashed: true, detachedMemberHeldLease: true, oldInputReplayed: false, ranNextAfterScopeExit: true,
    recoveredMissingReceipt: hostCrashLostReceipt, fileAppends: 1 }
}

async function verifyWindowsJobCrash(projectId, confirmation) {
  const { DatabaseSync } = await import('node:sqlite')
  const { rpc } = server
  const first = await createStartRequest(rpc, projectId, confirmation, crashTaskGoal)
  const next = await createStartRequest(rpc, projectId, confirmation, successorGoal)
  const admitted = await rpc('startRun', { request: first })
  const queued = await rpc('startRun', { request: next })
  const deadline = AbortSignal.timeout(35_000)
  const [writer, sdk] = await Promise.all(['scope-tool.pid', 'scope-sdk.pid'].map(file => waitForPidFile(file, deadline))).catch(async error => {
    const { runs: [run] } = await rpc('detail', { projectId, taskId: first.taskId })
    const latest = modelRequests.map(body => JSON.parse(body).messages.at(-1))
    throw new Error(`Windows Job fixture processes did not start. ${JSON.stringify({ run, latest })}\n${server.diagnostic()}`, { cause: error })
  })
  windowsMembers = [writer, sdk]
  assert.notEqual(writer, sdk)
  assert.ok(windowsMembers.every(processAlive))
  const before = await pollRun(rpc, projectId, first.taskId, run => run.inputAttemptedAt !== null)
  const receipt = windowsLostReceipt ? await waitForFaultMarker(deadline) :
    (await pollRun(rpc, projectId, first.taskId, run => run.receipt !== null)).receipt
  if (windowsLostReceipt) assert.equal(before.receipt, null)

  const contender = await boot(true)
  try {
    const { runs: [stillOwned] } = await contender.rpc('detail', { projectId, taskId: first.taskId })
    const { runs: [waiting] } = await contender.rpc('detail', { projectId, taskId: next.taskId })
    assert.equal(stillOwned.connection, before.connection)
    assert.equal(stillOwned.exitSource ?? null, null)
    assert.equal(waiting.state, 'queued')
    assert.equal(waiting.inputAttemptedAt, null)
    assert.equal(modelRequests.length, 1)
    assert.ok(windowsMembers.every(processAlive))
  } finally { await contender.stop() }

  await server.crash()
  // The watcher settles its Job before a replacement Host invokes recovery.
  try {
    while (windowsMembers.some(processAlive)) await delay(20, undefined, { signal: deadline })
  } catch (error) {
    throw new Error(`Windows SDK or tool survived Host exit: ${windowsMembers.filter(processAlive)}\n${server.diagnostic()}`, { cause: error })
  }
  const stored = new DatabaseSync(database)
  let proofPath
  let jobId
  try {
    const run = JSON.parse(stored.prepare('SELECT value FROM u_taskboard_runs WHERE key = ?').get(admitted.runId).value)
    assert.equal(run.processScope.identity.kind, 'windows-job')
    jobId = run.processScope.identity.jobId
    proofPath = join(run.admission.session.home, `taskboard-job-${jobId}.exit`)
    if (windowsLostReceipt) assert.equal(run.receipt ?? null, null)
    if (windowsScopeLegacy || windowsScopeForeign) {
      if (windowsScopeLegacy) delete run.processScope
      else run.processScope.identity.installation = '0'.repeat(64)
      stored.prepare('UPDATE u_taskboard_runs SET value = ? WHERE key = ?').run(JSON.stringify(run), admitted.runId)
    }
  } finally { stored.close() }
  while (true) {
    try {
      assert.equal(await readFile(proofPath, 'utf8'), 'Global\\ai.deepseek.dsh.sdk.' + jobId)
      break
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
    try { await delay(20, undefined, { signal: deadline }) } catch (error) {
      throw new Error(`Windows Job watcher did not save its exit receipt.\n${server.diagnostic()}`, { cause: error })
    }
  }
  if (windowsScopeMissingProof) await rm(proofPath)

  server = await boot(true)
  const replay = await Promise.all([first, next, next].map(request => server.rpc('startRun', { request })))
  assert.deepEqual(replay, [admitted, queued, queued])
  if (windowsScopeUnverified) {
    const active = await server.rpc('detail', { projectId, taskId: first.taskId })
    const waiting = await server.rpc('detail', { projectId, taskId: next.taskId })
    assert.equal(active.runs[0].state, 'running')
    assert.equal(active.runs[0].exitSource ?? null, null)
    assert.equal(waiting.runs[0].state, 'queued')
    assert.equal(waiting.runs[0].inputAttemptedAt, null)
    assert.equal(modelRequests.length, 1)
    const evidence = windowsScopeLegacy ? 'absent' : windowsScopeForeign ? 'different-installation' : 'missing-quiescence-receipt'
    return { evidence, leaseRetained: true, queuedInputSent: false }
  }

  const stopped = await pollRun(server.rpc, projectId, first.taskId, run => run.state === 'interrupted')
  assert.equal(stopped.receipt, receipt)
  assert.equal(stopped.exitSource, 'persisted SDK Windows Job Object')
  const finished = await pollRun(server.rpc, projectId, next.taskId, run => run.state === 'finished')
  assert.equal(finished.runId, queued.runId)
  assert.ok(finished.receipt)
  assert.deepEqual(windowsMembersAtSuccessor, [])
  assert.equal(modelRequests.length, 2)
  assert.match(modelRequests[1], new RegExp(successorGoal))
  assert.equal((await readFile(join(projectRoot, 'scope-writes.log'), 'utf8')).trim(), String(writer))
  return { liveHostLeaseRetained: true, hostCrashed: true, processesExited: windowsMembers.length, watcherRecordedQuiescence: true,
    recoveredMissingReceipt: true, nextRunFinished: true, duplicateInputs: 0 }
}

async function verifyHostCrashBeforeReceipt(projectId, confirmation) {
  const { rpc } = server
  const start = await createStartRequest(rpc, projectId, confirmation, 'Use the exact same prompt text')
  const { taskId } = start
  const first = await rpc('startRun', { request: start })
  const original = await pollRun(rpc, projectId, taskId, run => run.state === 'finished')
  assert.ok(original.receipt)
  const { task } = await rpc('detail', { projectId, taskId })
  const planned = await rpc('planTask', { request: { commandId: randomUUID(), projectId, taskId, expectedVersion: task.version } })
  const directory = await rpc('inspectPriorWorkspace', { projectId, taskId, priorRun: first.runId })
  await writeFile(join(root, 'withhold-prompt'), '')
  const attempt = { ...start, commandId: randomUUID(), expectedVersion: planned.version, previousRun: first.runId, mode: 'resume', confirmation: directory }
  const second = await rpc('startRun', { request: attempt })
  assert.equal(await waitForFaultMarker(AbortSignal.timeout(15_000)), 'prompt withheld')
  const pending = await pollRun(rpc, projectId, taskId, run => run.runId === second.runId && run.inputAttemptedAt)
  assert.equal(pending.receipt, null)
  assert.equal(pending.sessionId, original.sessionId)
  await server.crash()
  server = await boot(true)
  const recovered = await pollRun(server.rpc, projectId, taskId, run => run.runId === second.runId && run.state === 'interrupted')
  assert.equal(recovered.receipt, null)
  assert.ok(recovered.inputAttemptedAt)
  assert.deepEqual(await server.rpc('startRun', { request: attempt }), second)
  assert.equal(modelRequests.length, 1)
  return { rejectedIdenticalOldInput: true, interruptedWithoutReceipt: true, originallyAcceptedInputs: 1 }
}

async function verifyInteractions(rpc, projectId, confirmation) {
  const start = await createStartRequest(rpc, projectId, confirmation, 'Ask a question and wait for file approvals')
  const { taskId } = start
  const { runId } = await rpc('startRun', { request: start })
  const target = { projectId, taskId, runId }
  const deadline = AbortSignal.timeout(15_000)
  const pending = () => rpc('pendingRunInteractions', target)
  const answer = reply => rpc('answerRunInteraction', { request: { ...target, ...reply } })
  const waitForRequest = async (kind, previousId) => {
    for (;;) {
      const request = (await pending()).find(item => item.kind === kind && item.requestId !== previousId)
      if (request) return request
      await delay(20, undefined, { signal: deadline })
    }
  }
  const question = await waitForRequest('question')
  assert.equal(question.questions[0].id, 'color')
  const choice = selected => ({ kind: 'question', requestId: question.requestId, result: { answers: [{ id: 'color', selected: [selected] }] } })
  await assert.rejects(answer(choice('Purple')), /answer must match each offered question/)
  await assert.rejects(answer({ kind: 'approval', requestId: question.requestId, outcome: 'allowed-once' }), /no longer pending/)
  await assert.rejects(answer({ ...choice('Blue'), taskId: randomUUID() }), /unknown interaction target/)
  await answer(choice('Blue'))
  const approval = await waitForRequest('approval')
  assert.equal(approval.toolName, 'write')
  assert.match(modelRequests[1], /Blue/)
  const allow = requestId => ({ kind: 'approval', requestId, outcome: 'allowed-once' })
  await answer(allow(approval.requestId))
  await assert.rejects(answer(allow(approval.requestId)), /no longer pending/)
  const rejected = await waitForRequest('approval', approval.requestId)
  assert.equal(await readFile(join(projectRoot, 'approval-allowed.txt'), 'utf8'), 'one scoped write')
  await answer({ kind: 'approval', requestId: rejected.requestId, outcome: 'rejected' })
  const cancelled = await waitForRequest('approval', rejected.requestId)
  const { task } = await rpc('detail', { projectId, taskId })
  await rpc('stopRun', { request: { ...target, commandId: randomUUID(), expectedVersion: task.version, force: false } })
  await assert.rejects(answer(allow(cancelled.requestId)), /no longer pending/)
  assert.deepEqual(await pending(), [])
  await assert.rejects(stat(join(projectRoot, 'approval-rejected.txt')), { code: 'ENOENT' })
  await assert.rejects(stat(join(projectRoot, 'approval-cancelled.txt')), { code: 'ENOENT' })
  assert.equal(modelRequests.length, 4)
  const stopped = await pollRun(rpc, projectId, taskId, run => run.interactions.some(item => item.requestId === cancelled.requestId && item.state === 'withdrawn'))
  assert.deepEqual(stopped.interactions.map(item => [item.kind, item.state]), [
    ['question', 'answered'], ['approval', 'answered'], ['approval', 'answered'], ['approval', 'withdrawn'],
  ])
  return { questionAnswered: true, oneWriteAllowed: true, secondWriteRejected: true, cancelledRequestFenced: true }
}

async function verifyDisconnect(rpc, projectId, confirmation) {
  const first = await createStartRequest(rpc, projectId, confirmation,
    'Reconcile the committed Session after SDK disconnect', 'Disconnected SDK Run')
  const next = await createStartRequest(rpc, projectId, confirmation, 'Wait for independent evidence of runtime exit')
  const firstRun = await rpc('startRun', { request: first })
  const nextRun = await rpc('startRun', { request: next })
  const recovered = await pollRun(rpc, projectId, first.taskId, run => run.connection === 'suspect' && run.lastEvent?.type === 'turn/end')
  assert.equal(recovered.state, 'running')
  assert.equal(recovered.control, 'normal')
  assert.ok(recovered.receipt)
  const { task: queuedTask, runs: [queued] } = await rpc('detail', { projectId, taskId: next.taskId })
  assert.equal(queued.state, 'queued')
  assert.equal(queued.inputAttemptedAt, null)
  assert.equal(modelRequests.length, 1)
  assert.deepEqual(await rpc('inspectRunInputEvidence', { projectId, taskId: next.taskId, runId: nextRun.runId }), { status: 'not-attempted' })
  await rpc('cancelQueuedRun', { request: {
    commandId: randomUUID(), projectId, taskId: next.taskId, runId: nextRun.runId, expectedVersion: queuedTask.version,
  } })
  const { task } = await rpc('detail', { projectId, taskId: first.taskId })
  await rpc('stopRun', { request: {
    commandId: randomUUID(), projectId, taskId: first.taskId, runId: firstRun.runId, expectedVersion: task.version, force: false,
  } })
  await rpc('recheckRunStop', { projectId, taskId: first.taskId, runId: firstRun.runId })
  const { runs: [stopped] } = await rpc('detail', { projectId, taskId: first.taskId })
  assert.equal(stopped.state, hasNativeScope ? 'interrupted' : 'running')
  assert.equal(stopped.lastEvent?.seq, recovered.lastEvent.seq)
  await server.stop()
  server = await boot(true)
  const target = { projectId, taskId: first.taskId, runId: firstRun.runId }
  const beforeCheck = await server.rpc('detail', { projectId, taskId: first.taskId })
  const observation = await server.rpc('inspectRunInputEvidence', target)
  assert.equal(observation.status, 'observed')
  assert.equal(observation.receipt, recovered.receipt)
  assert.equal(observation.outcome, 'finished')
  assert.ok(observation.position.seq >= recovered.lastEvent.seq)
  await assert.rejects(server.rpc('inspectRunInputEvidence', { ...target, taskId: next.taskId }), /unknown Run input/)
  const source = join(root, 'sessions', recovered.sessionId)
  const withheld = join(root, 'withheld-reconciliation-session')
  await rename(source, withheld)
  try {
    assert.deepEqual(await server.rpc('inspectRunInputEvidence', target), { status: 'unconfirmed' })
  } finally {
    await rename(withheld, source)
  }
  const { inspectSdkSessionReceipt } = await import('./taskboard-browser.mjs')
  await inspectSdkSessionReceipt(server.url, server.cookie, task.title, recovered.receipt)
  assert.deepEqual(await server.rpc('detail', { projectId, taskId: first.taskId }), beforeCheck)
  assert.equal(modelRequests.length, 1)
  return { committedEndingRecovered: true, disconnectHeldLease: true, inputSentOnce: true, inspectedAfterRestart: true }
}

async function verifyTaskBudget(projectId, confirmation) {
  const first = await createStartRequest(server.rpc, projectId, confirmation, 'Use one model request from the task allowance')
  const { taskId } = first
  const budget = (target = taskId, resumeRun = null) => server.rpc('taskBudgets', { projectId, taskId: target, resumeRun })
  const policyFile = join(root, 'task-budget.yml')
  const policyText = await readFile(policyFile, 'utf8')
  await writeFile(policyFile, '[]')
  assert.deepEqual(await budget(), { repairs: { limit: 2, used: 0 }, sdkRequests: null })
  await writeFile(policyFile, policyText.replace('maxRequests: 1', 'maxRequests: !!js "1"'))
  assert.equal((await budget()).sdkRequests, 'unavailable')
  await writeFile(policyFile, policyText)
  assert.deepEqual(await budget(), { repairs: { limit: 2, used: 0 }, sdkRequests: { limit: 1, used: 0 } })
  await assert.rejects(stat(join(root, 'requests.db')), { code: 'ENOENT' })
  const { runId } = await server.rpc('startRun', { request: first })
  const started = await pollRun(server.rpc, projectId, taskId, run => run.state === 'finished' || run.state === 'failed')
  assert.equal(started.state, 'finished', JSON.stringify(started.sdkFailure))
  assert.equal(modelRequests.length, 1)
  await server.stop()
  server = await boot(true)
  assert.deepEqual((await budget(taskId, runId)).sdkRequests, { limit: 1, used: 1 })
  const { task } = await server.rpc('detail', { projectId, taskId })
  const planned = await server.rpc('planTask', { request: { projectId, taskId, commandId: randomUUID(), expectedVersion: task.version } })
  const { inspectTaskBudgetPage } = await import('./taskboard-browser.mjs')
  await inspectTaskBudgetPage(server.url, server.cookie, async () => {
    await writeFile(policyFile, '[]')
  })
  await writeFile(policyFile, policyText)
  await server.rpc('startRun', { request: {
    ...first, commandId: randomUUID(), expectedVersion: planned.version, previousRun: runId,
    confirmation: await server.rpc('inspectProject', { projectId }),
  } })
  const refused = await pollRun(server.rpc, projectId, taskId, run => run.runId !== runId && run.state === 'failed')
  assert.notEqual(refused.sessionId, started.sessionId)
  assert.deepEqual(refused.sdkFailure, { code: 'LOCAL_REQUEST_BUDGET_EXHAUSTED' })
  assert.equal(modelRequests.length, 1)
  const separate = await createStartRequest(server.rpc, projectId, confirmation, 'A separate Task has its own allowance')
  assert.deepEqual((await budget(separate.taskId)).sdkRequests, { limit: 1, used: 0 })
  await server.rpc('startRun', { request: separate })
  await pollRun(server.rpc, projectId, separate.taskId, run => run.state === 'finished')
  assert.equal(modelRequests.length, 2)
  return { budgetDialog: true, separateSessions: true, exhaustedAcrossRestart: true, separateTaskAdmitted: true, modelRequests: 2 }
}

async function verifyTaskTools(rpc, projectId, confirmation) {
  const start = await createStartRequest(rpc, projectId, confirmation, 'Read and post progress to the current task', 'Dispatch fixture', 'Only inspect source files', 'medium')
  const other = await createStartRequest(rpc, projectId, confirmation, 'Leave a different task untouched')
  const { taskId } = start
  const { runId } = await rpc('startRun', { request: start })
  await pollRun(rpc, projectId, taskId, run => run.state === 'finished' || run.stopFailure !== null)
  const view = await rpc('detail', { projectId, taskId })
  const posts = view.activity.filter(item => item.action === 'run-progress')
  assert.equal(posts.length, 1)
  assert.equal(posts[0].comment, 'Source inspection finished')
  assert.equal(posts[0].runId, runId)
  assert.equal(posts[0].actor, 'runtime')
  const untouched = await rpc('detail', { projectId, taskId: other.taskId })
  assert.equal(untouched.activity.length, 2)
  assert.equal(untouched.task.status, 'todo')
  assert.equal(view.task.status, hasNativeScope ? 'blocked' : 'in_progress')
  const tools = JSON.parse(modelRequests[0]).tools.map(tool => tool.name)
  assert.deepEqual(tools.filter(name => name.startsWith('taskboard_')).sort(), ['taskboard_read', 'taskboard_submit_delivery', 'taskboard_update'])
  assert.match(modelRequests[2], /[Uu]nrecognized key/)
  assert.match(modelRequests[3], /task version conflict/)
  return { scopedRead: true, scopedProgress: true, extraScopeRejected: true, staleVersionRejected: true }
}

async function verifyDelivery(rpc, projectId, confirmation) {
  const start = await createStartRequest(rpc, projectId, confirmation, 'Submit evidence after updating notes.txt')
  const nextProjectId = randomUUID()
  const nextDirectory = join(root, 'next-project')
  await mkdir(nextDirectory)
  await rpc('createProject', { request: {
    commandId: randomUUID(), expectedVersion: 0, project: { id: nextProjectId, title: 'Queued after delivery', root: nextDirectory },
  } })
  const nextConfirmation = await rpc('inspectProject', { projectId: nextProjectId })
  const next = await createStartRequest(rpc, nextProjectId, nextConfirmation, 'Receive input after the delivery releases its lease')
  const { taskId } = start
  const { runId } = await rpc('startRun', { request: start })
  const nextRun = await rpc('startRun', { request: next })
  const sealed = await pollRun(rpc, projectId, taskId, run => run.state === 'finished')
  assert.equal(sealed.endReason, 'delivery sealed after runtime exit')
  assert.equal(sealed.connection, 'disconnected')
  const { task, deliveries, reviews, activity } = await rpc('detail', { projectId, taskId })
  assert.equal(task.status, 'in_review')
  assert.deepEqual(reviews, [])
  assert.equal(deliveries.length, 1)
  assert.equal(deliveries[0].runId, runId)
  assert.match(deliveries[0].snapshot, /^[a-f0-9]{64}$/)
  assert.equal(activity.filter(item => item.action === 'delivery-submitted').length, 1)
  assert.equal(await readFile(join(projectRoot, 'notes.txt'), 'utf8'), reviewedNotes)
  assert.match(modelRequests[4], /Too small: expected array/)
  const firstDelivery = deliveries[0]
  const identify = { projectId, taskId, deliveryId: firstDelivery.id }
  const readDelivery = () => rpc('deliveryDetail', identify)
  const readDiff = () => rpc('deliveryDiff', { ...identify, path: 'notes.txt' })
  const [evidence, diff] = await Promise.all([readDelivery(), readDiff()])
  assert.equal(evidence.code.gitDiffCheck, backupProbe ? 'failed' : 'passed')
  const [result] = evidence.validationResults
  assert.ok(Number.isFinite(Date.parse(result.observedAt)))
  assert.deepEqual(result, { check: 'git-diff-check', snapshot: firstDelivery.snapshot, status: backupProbe ? 'failed' : 'passed',
    exitCode: backupProbe ? 2 : 0, observedAt: evidence.code.gitDiffObservation.observedAt, reason: null })
  assert.equal(evidence.code.fingerprint, firstDelivery.snapshot)
  assert.equal(evidence.code.baseline, confirmation.head)
  assert.deepEqual(evidence.code.files, [{ path: 'notes.txt', status: 'modified' }])
  const fileReference = { ...evidence.reference, kind: 'file', path: 'notes.txt' }
  const checkReference = { ...evidence.reference, kind: 'validation', check: result.check }
  const readArtifact = reference => rpc('readDeliveryArtifact', { reference })
  assert.deepEqual(await readArtifact(fileReference), { kind: 'file', file: evidence.code.files[0], diff })
  assert.deepEqual(await readArtifact(checkReference), { kind: 'validation', result })
  await assert.rejects(readArtifact({ ...fileReference, version: fileReference.version + 1 }), /differs from the sealed version/)
  await assert.rejects(readArtifact({ ...fileReference, path: '../secrets' }), /outside the delivery snapshot/)
  await assert.rejects(readArtifact({ ...checkReference, check: 'npm-build' }), /unknown delivery check/)
  await assert.rejects(readArtifact({ ...checkReference, projectId: nextProjectId }), /unknown delivery target/)
  assert.deepEqual(evidence.verification, [{ criterion: 'Record a receipt', status: 'not-run', evidence: 'Fixture has no automated check' }])
  const reviewPackage = await rpc('exportReviewPackage', identify)
  assert.deepEqual(JSON.parse(reviewPackage), {
    format: 'dsh-taskboard-review', version: 1, deliveryId: firstDelivery.id, deliveryVersion: 1, revision: 1,
    snapshot: firstDelivery.snapshot, riskLevel: null, criteria: { passed: 0, failed: 0, 'not-run': 1, 'not-applicable': 0 },
    code: { scope: 'git', files: { added: 0, modified: 1, deleted: 0, untracked: 0, declared: 0 } },
    projectChecks: [{ check: 'git-diff-check', status: result.status, exitCode: result.exitCode, reason: null }],
    reportedIssues: evidence.knownIssues.length, reportedUnfinished: evidence.unfinished.length,
  })
  await assert.rejects(rpc('exportReviewPackage', { ...identify, taskId: next.taskId }), /unknown delivery target/)
  await assert.rejects(rpc('exportReviewPackage', { ...identify, projectId: nextProjectId }), /unknown delivery target/)
  assert.equal(diff.kind, 'patch')
  assert.match(diff.text, /\+reviewed work/)
  await assert.rejects(rpc('deliveryDiff', { ...identify, path: '../secrets' }), /outside the delivery snapshot/)
  await assert.rejects(rpc('deliveryDetail', { ...identify, taskId: next.taskId }), /unknown delivery target/)
  const decide = request => rpc('reviewDelivery', { request })
  const decision = {
    ...identify, commandId: randomUUID(), expectedVersion: task.version, revision: firstDelivery.revision,
    deliveryVersion: firstDelivery.version, snapshot: firstDelivery.snapshot, verdict: 'accept', feedback: '', waivers: [],
  }
  const waivers = [{ criterion: evidence.verification[0].criterion, reason: 'Read the sealed diff manually' }]
  await assert.rejects(decide(decision), /requires a human waiver/)
  await writeFile(join(projectRoot, 'notes.txt'), 'unsaved change after delivery\n')
  await assert.rejects(decide({ ...decision, waivers }), /requirements or code have changed/)
  await assert.rejects(readDiff(), /delivery workspace has changed/)
  await assert.rejects(readArtifact(fileReference), /delivery workspace has changed/)
  assert.deepEqual(await readArtifact(checkReference), { kind: 'validation', result })
  await writeFile(join(projectRoot, 'notes.txt'), reviewedNotes)
  const revision = await rpc('editTask', { request: {
    commandId: randomUUID(), projectId, taskId, expectedVersion: task.version,
    requirements: { title: task.title, description: '  Verify the updated notes for release\n', constraints: 'Keep the notes filename', riskLevel: 'low',
      workflow: { template: 'task.standard.v1', steps: ['Inspect the sealed change', 'Record verification'] }, acceptance: task.acceptance,
      priority: task.priority, labels: task.labels },
  } })
  assert.equal((await readDelivery()).stale, true)
  await assert.rejects(decide({ ...decision, expectedVersion: revision.version, waivers }), /requirements or code have changed/)
  const feedback = 'Document the final evidence after the requirements change'
  const returned = await decide({ ...decision, expectedVersion: revision.version, verdict: 'return', feedback })
  const nextFinished = await pollRun(rpc, nextProjectId, next.taskId, run => run.runId === nextRun.runId && run.state === 'finished')
  assert.ok(nextFinished.receipt)
  assert.equal(nextFinished.endReason, 'execution ended without a delivery')
  const { provider, model } = await rpc('executionRoute', { projectId })
  const artifacts = [fileReference, checkReference]
  const request = { projectId, taskId, expectedVersion: returned.version, previousRun: runId, materials: [],
    confirmedRoute: { provider, model }, artifacts }
  const checked = await rpc('previewRunInput', { request })
  assert.ok(checked.confirmation)
  assert.deepEqual(checked.input.artifacts, artifacts)
  const startRetry = { ...request, commandId: randomUUID(), confirmation: await rpc('inspectProject', { projectId }) }
  await assert.rejects(rpc('startRun', { request: startRetry }), /require a confirmed SDK input/)
  await assert.rejects(rpc('startRun', { request: { ...startRetry, confirmedInput: checked.confirmation, artifacts: [fileReference] } }),
    /differs from the Run preview/)
  await assert.rejects(rpc('previewRunInput', { request: { ...request, artifacts: [fileReference, fileReference] } }), /duplicate delivery artifact/)
  await assert.rejects(rpc('previewRunInput', { request: { projectId: nextProjectId, taskId: next.taskId,
    expectedVersion: (await rpc('detail', { projectId: nextProjectId, taskId: next.taskId })).task.version,
    previousRun: nextRun.runId, confirmedRoute: { provider, model }, materials: [], artifacts } }), /unknown delivery target/)
  if (backupProbe) {
    await rpc('startRun', { request: { ...startRetry, confirmedInput: checked.confirmation } })
  } else {
    const { queueWithDeliveryReferences } = await import('./taskboard-browser.mjs')
    await queueWithDeliveryReferences(server.url, server.cookie, task.title)
  }
  const retry = (await rpc('detail', { projectId, taskId })).runs.at(-1)
  const retrySpec = await rpc('runTaskSpec', { projectId, taskId, runId: retry.runId })
  assert.deepEqual(retrySpec.input, checked.input)
  await pollRun(rpc, projectId, taskId, run => run.runId === retry.runId && run.state === 'finished')
  assert.match(modelRequests[7], new RegExp(feedback))
  assert.match(modelRequests[7], /Keep the notes filename/)
  assert.ok(JSON.parse(modelRequests[7]).messages.some(message =>
    message.role === 'user' && (typeof message.content === 'string' ? message.content === JSON.stringify(checked.input)
      : message.content.some(block => block.type === 'text' && block.text === JSON.stringify(checked.input)))))
  assert.deepEqual(taskToolResult(modelRequests[8], 8).workflow, { template: 'task.standard.v1', steps: ['Inspect the sealed change', 'Record verification'] })
  assert.equal(taskToolResult(modelRequests[8], 8).riskLevel, 'low')
  assert.equal(taskToolResult(modelRequests[8], 8).constraints, 'Keep the notes filename')
  const revised = await rpc('detail', { projectId, taskId })
  const updatedDelivery = revised.deliveries.at(-1)
  assert.equal(await rpc('exportReviewPackage', identify), reviewPackage)
  const laterPackage = JSON.parse(await rpc('exportReviewPackage', { ...identify, deliveryId: updatedDelivery.id }))
  assert.equal(laterPackage.riskLevel, 'low')
  assert.equal(laterPackage.revision, updatedDelivery.revision)
  assert.equal(revised.deliveries.length, 2)
  assert.equal(updatedDelivery.version, 2)
  assert.equal(updatedDelivery.revision, 2)
  assert.equal(updatedDelivery.runId, retry.runId)
  const finalDecision = { ...decision, commandId: randomUUID(), deliveryId: updatedDelivery.id, deliveryVersion: updatedDelivery.version,
    revision: updatedDelivery.revision, snapshot: updatedDelivery.snapshot, expectedVersion: revised.task.version, waivers }
  if (backupProbe) {
    await assert.rejects(decide(finalDecision), /unsuccessful project check requires a reason/)
    finalDecision.feedback = 'Accepted the trailing space in the expected text fixture'
  }
  const [accepted, duplicate] = await Promise.all([decide(finalDecision), decide(finalDecision)])
  assert.deepEqual(duplicate, accepted)
  await assert.rejects(decide({ ...finalDecision, commandId: randomUUID(), verdict: 'return', waivers: [],
    feedback: 'Return from an older view of the delivery',
  }), /delivery is no longer reviewable/)
  await writeFile(join(projectRoot, 'notes.txt'), 'changed after review\n')
  assert.deepEqual(await decide(finalDecision), accepted)
  const done = await rpc('detail', { projectId, taskId })
  assert.equal(done.task.status, 'done')
  assert.equal(done.task.version, accepted.version)
  assert.equal(done.reviews.at(-1).commandId, finalDecision.commandId)
  assert.equal(done.activity.filter(entry => entry.commandId === finalDecision.commandId).length, 1)
  assert.deepEqual(done.reviews.map(review => [review.verdict, review.deliveryId]), [['return', firstDelivery.id], ['accept', updatedDelivery.id]])
  const handoff = JSON.parse(await rpc('exportHandoff', { projectId }))
  assert.deepEqual(handoff.deliveries.find(item => item.id === firstDelivery.id).reference, evidence.reference)
  assert.deepEqual(handoff.runs.find(item => item.runId === retry.runId).selectedArtifacts, artifacts)
  if (!backupProbe) {
    const archive = await rpc('exportBackup', {})
    await server.stop()
    server = await boot(true, join(root, 'delivery-reference-restore'))
    const altered = JSON.parse(archive)
    altered.payload.runs.find(run => run.admission.runId === retry.runId).admission.artifacts[0].path = 'omitted.txt'
    await assert.rejects(server.rpc('restoreBackup', { archive: encodeBackup(altered) }), /outside the delivery snapshot/)
    await server.rpc('restoreBackup', { archive })
    assert.deepEqual(await server.rpc('runTaskSpec', { projectId, taskId, runId: retry.runId }), retrySpec)
    assert.deepEqual(await server.rpc('readDeliveryArtifact', { reference: checkReference }), { kind: 'validation', result })
  }
  return { invalidEvidenceRejected: true, deliverySealed: true, humanReviewRequired: true, queuedRunReceivedInput: true,
    staleCodeAndRequirementsRejected: true, feedbackReachedRetry: true, acceptedWithWaiver: true, artifactReferences: true }
}

async function verifyDispatch(rpc, projectId, confirmation, modelRequests) {
  const first = await createStartRequest(rpc, projectId, confirmation, 'Send one saved task snapshot', 'Dispatch fixture', 'Preserve the existing API', 'high',
    { template: lostReceipt ? 'task.milestone.v1' : 'task.standard.v1', steps: ['Inspect the existing API', 'Verify the receipt'] })
  const next = await createStartRequest(rpc, projectId, confirmation, 'Keep the second Run in the queue')
  const [started, replay] = await Promise.all([
    rpc('startRun', { request: first }), rpc('startRun', { request: first }),
  ])
  assert.deepEqual(replay, started)
  const queued = await rpc('startRun', { request: next })
  const run = await pollRun(rpc, projectId, first.taskId, candidate => candidate.receipt !== null || candidate.launchFailure !== null)
  assert.equal(run.state, 'running', JSON.stringify(run))
  assert.ok(run.inputAttemptedAt)
  assert.ok(run.receipt)
  assert.equal(run.receipt, await readFile(faultMarker, 'utf8'))
  const second = await pollRun(rpc, projectId, next.taskId, () => true)
  assert.equal(second.state, 'queued')
  assert.equal(second.inputAttemptedAt, null)
  await rpc('cancelQueuedRun', { request: { commandId: randomUUID(), projectId, taskId: next.taskId, expectedVersion: queued.version, runId: queued.runId } })
  dispatchRelease.resolve()
  const deadline = AbortSignal.timeout(15_000)
  while (modelRequests.length === 0) await delay(20, undefined, { signal: deadline })
  assert.equal(modelRequests.length, 1)
  const recorded = (await readFile(dispatchSession, 'utf8')).trim().split('\n').map(line => JSON.parse(line))
  const expectedInput = recorded.find(event => event.type === 'user/message' && event.data.source.kind === 'user').data.content[0].text
  const input = await rpc('runInput', { projectId, taskId: first.taskId, runId: started.runId })
  assert.deepEqual(input, JSON.parse(expectedInput))
  await assert.rejects(rpc('runInput', { projectId, taskId: next.taskId, runId: started.runId }), /unknown Run input/)
  await assert.rejects(rpc('runInput', { projectId: randomUUID(), taskId: first.taskId, runId: started.runId }), /unknown Run input/)
  const canceledInput = await rpc('runInput', { projectId, taskId: next.taskId, runId: queued.runId })
  assert.equal(canceledInput.description, 'Keep the second Run in the queue')
  const messages = JSON.parse(modelRequests[0]).messages
  assert.ok(messages.some(message => message.role === 'user' && (message.content === expectedInput ||
    (Array.isArray(message.content) && message.content.some(block => block.type === 'text' && block.text === expectedInput)))))
  assert.doesNotMatch(modelRequests[0], /Keep the second Run in the queue/)
  const progressed = await pollRun(rpc, projectId, first.taskId, candidate => candidate.lastEvent?.type === 'turn/end')
  assert.ok(progressed.lastEvent.seq >= 0)
  assert.ok(progressed.lastEvent.time > 0)
  const stopped = await pollRun(rpc, projectId, first.taskId, candidate => candidate.state === 'finished' || candidate.stopFailure !== null)
  const stopRetainedLease = !hasNativeScope
  assert.equal(stopped.stopFailure, stopRetainedLease ? 'scope-unknown' : null)
  assert.equal(stopped.state, stopRetainedLease ? 'running' : 'finished')
  return {
    sdkReceipt: true, receiptRecoveredFrom: lostReceipt ? 'session' : 'replied', modelRequests: 1,
    queueCanceled: true, stopRetainedLease, committedEventObserved: true,
  }
}

async function readRunUsageReplay() {
  const session = (await readFile(dispatchSession, 'utf8')).trim().split('\n').map(line => JSON.parse(line))
  const input = session.find(event => event.type === 'user/message' && event.data.source.kind === 'user')
  const reply = session.find(event => event.type === 'assistant/message')
  const { title, description, constraints, riskLevel, workflow } = JSON.parse(input.data.content[0].text)
  const [{ text }] = reply.data.message.content
  const { inputTokens, outputTokens } = reply.data.usage
  return { title, description, constraints, riskLevel, workflow, text, inputTokens, outputTokens }
}

async function verifyResume(rpc, projectId, confirmation, modelRequests) {
  const originalGoal = resumeCompacted ? `${priorContext} `.repeat(36).trim() : 'Original continuation context'
  const original = usageReplay ? await createStartRequest(rpc, projectId, confirmation, usageReplay.description,
    usageReplay.title, usageReplay.constraints, usageReplay.riskLevel, usageReplay.workflow)
    : await createStartRequest(rpc, projectId, confirmation, originalGoal)
  const { taskId } = original
  const settle = async (runId) => {
    await pollRun(rpc, projectId, taskId, run => run.runId === runId && run.state === 'finished')
    return rpc('detail', { projectId, taskId })
  }
  const waitForRequests = async (count) => {
    const deadline = AbortSignal.timeout(15_000)
    while (modelRequests.length < count) await delay(20, undefined, { signal: deadline })
  }
  const first = await rpc('startRun', { request: original })
  const started = await pollRun(rpc, projectId, taskId, run => run.receipt !== null)
  await waitForRequests(1)
  const stopped = await settle(first.runId)
  assert.equal(stopped.runs[0].state, 'finished')
  let expectedVersion = stopped.task.version
  if (resumeCompacted) {
    const { title, priority, acceptance, labels } = stopped.task
    const revised = await rpc('editTask', { request: { projectId, taskId, expectedVersion, commandId: randomUUID(),
      requirements: { title, priority, acceptance, labels, description: 'Continue with the newly selected context' },
    } })
    expectedVersion = revised.version
  }
  const planned = await rpc('planTask', { request: { commandId: randomUUID(), projectId, taskId, expectedVersion } })
  const directory = await rpc('inspectPriorWorkspace', { projectId, taskId, priorRun: first.runId })
  assert.equal(modelRequests.length, 1)
  const request = { ...original, commandId: randomUUID(), expectedVersion: planned.version, previousRun: first.runId,
    mode: 'resume', confirmation: directory, materials: [{ reference: 'selected', text: 'New continuation material' }],
  }
  const prior = stopped.runs[0]
  const originalSpec = await rpc('runTaskSpec', { projectId, taskId, runId: first.runId })
  const session = join(root, 'sessions', prior.sessionId)
  const complete = join(root, 'complete-continuation-session')
  await rename(session, complete)
  await writeSessionCopy(complete, session, prior.sessionId, events => {
    const position = events.findIndex(event => event.seq === prior.lastEvent.seq)
    assert.ok(position > 0)
    return events.slice(0, position)
  })
  await assert.rejects(rpc('startRun', { request }), /recorded Session position/)
  assert.deepEqual((await rpc('detail', { projectId, taskId })).runs.map(run => run.runId), [first.runId])
  assert.equal(modelRequests.length, 1)
  await rename(session, join(root, 'stale-continuation-session'))
  await rename(complete, session)
  const next = await rpc('startRun', { request })
  assert.notEqual(next.runId, first.runId)
  const continued = await pollRun(rpc, projectId, taskId, run => run.runId === next.runId && run.receipt !== null)
  assert.notEqual(continued.receipt, started.receipt)
  assert.equal(continued.sessionId, started.sessionId)
  assert.equal(continued.previousRun, first.runId)
  assert.deepEqual(continued.materialReferences, ['selected'])
  const resumedRequestCount = resumeCompacted ? 4 : 2
  await waitForRequests(resumedRequestCount)
  assert.equal(modelRequests.length, resumedRequestCount)
  if (resumeCompacted) {
    const [, overflow, summary, retried] = modelRequests
    assert.ok(overflow.includes(priorContext))
    assert.ok(summary.includes(priorContext))
    assert.ok(retried.includes('<compacted-summary>'))
    assert.ok(retried.includes(compactedContext))
    assert.ok(!retried.includes(priorContext))
  }
  assert.match(modelRequests.at(-1), /New continuation material/)
  const final = await settle(next.runId)
  assert.deepEqual(final.runs.map(run => run.state), ['finished', 'finished'])
  assert.deepEqual((await rpc('runInput', { projectId, taskId, runId: first.runId })).materials, [])
  assert.deepEqual((await rpc('runInput', { projectId, taskId, runId: next.runId })).materials, request.materials)
  assert.deepEqual(final.runs[0], prior)
  assert.deepEqual(await rpc('runTaskSpec', { projectId, taskId, runId: first.runId }), originalSpec)
  const continuedSpec = await rpc('runTaskSpec', { projectId, taskId, runId: next.runId })
  assert.equal(continuedSpec.authorization.commandId, request.commandId)
  assert.equal(continuedSpec.previousCheckpoint.receipt, prior.receipt)
  assert.deepEqual(continuedSpec.previousCheckpoint.lastEvent, prior.lastEvent)

  if (runUsageProbe) {
    await server.stop()
    server = await boot(true)
    await verifyResumedRunUsage(projectId, taskId, final.runs)
  }

  const knownReceipts = [started.receipt, continued.receipt]
  let previousRun = next.runId
  let currentVersion = final.task.version
  if (resumeCompacted) {
    await server.stop()
    server = await boot(true)
    const reloaded = await rpc('detail', { projectId, taskId })
    assert.deepEqual(reloaded, final)
    const planned = await rpc('planTask', { request: { commandId: randomUUID(), projectId, taskId, expectedVersion: reloaded.task.version } })
    const confirmation = await rpc('inspectPriorWorkspace', { projectId, taskId, priorRun: next.runId })
    const restarted = await rpc('startRun', { request: { ...request, commandId: randomUUID(), expectedVersion: planned.version,
      previousRun: next.runId, confirmation, materials: [{ reference: 'restart', text: 'Continue after the Host restart' }],
    } })
    const afterRestart = await settle(restarted.runId)
    const resumed = afterRestart.runs.at(-1)
    assert.equal(resumed.sessionId, continued.sessionId)
    assert.ok(resumed.receipt && !knownReceipts.includes(resumed.receipt))
    assert.deepEqual(afterRestart.runs.slice(0, 2), final.runs)
    await waitForRequests(resumedRequestCount + 1)
    assert.match(modelRequests.at(-1), /Continue after the Host restart/)
    assert.ok(modelRequests.at(-1).includes(compactedContext))
    knownReceipts.push(resumed.receipt)
    previousRun = restarted.runId
    currentVersion = afterRestart.task.version
  }
  const replanned = await rpc('planTask', { request: { commandId: randomUUID(), projectId, taskId, expectedVersion: currentVersion } })
  if (resumeCompacted) {
    const { provider, model } = await rpc('executionRoute', { projectId })
    const preview = await rpc('previewRunInput', { request: { projectId, taskId, expectedVersion: replanned.version,
      previousRun, confirmedRoute: { provider, model }, includePreviousHistory: true, materials: [] } })
    assert.ok(preview.confirmation)
    const excerpt = preview.input.previousHistory
    assert.ok(excerpt.replaceGeneration > 0)
    assert.ok(excerpt.conversation.some(item => item.text.includes(compactedContext)))
    assert.ok(!excerpt.conversation.some(item => item.text.includes(priorContext)))
  }
  const fresh = await rpc('startRun', { request: { ...original, commandId: randomUUID(), expectedVersion: replanned.version, previousRun,
    confirmation: null, materials: [{ reference: 'isolated', text: 'New isolated material' }],
  } })
  const isolated = await pollRun(rpc, projectId, taskId, run => run.runId === fresh.runId && run.receipt !== null)
  assert.notEqual(isolated.workspace, continued.workspace)
  assert.notEqual(isolated.sessionId, continued.sessionId)
  assert.deepEqual(isolated.materialReferences, ['isolated'])
  const finalRequestCount = resumedRequestCount + (resumeCompacted ? 2 : 1)
  await waitForRequests(finalRequestCount)
  assert.match(modelRequests.at(-1), /New isolated material/)
  assert.doesNotMatch(modelRequests.at(-1), /New continuation material/)
  assert.ok(!modelRequests.at(-1).includes(compactedContext))

  const closed = await settle(fresh.runId)
  const lastPlan = await rpc('planTask', { request: { commandId: randomUUID(), projectId, taskId, expectedVersion: closed.task.version } })
  const priorDirectory = await rpc('inspectPriorWorkspace', { projectId, taskId, priorRun: fresh.runId })
  await rename(join(root, 'sessions', isolated.sessionId), join(root, 'missing-session-fixture'))
  await assert.rejects(rpc('startRun', { request: { ...request, commandId: randomUUID(), expectedVersion: lastPlan.version,
    previousRun: fresh.runId, confirmation: priorDirectory, materials: [],
  } }), /original Session is missing/)
  assert.equal(modelRequests.length, finalRequestCount)
  const history = await rpc('detail', { projectId, taskId })
  if (runUsageProbe) {
    assert.deepEqual(await rpc('runUsage', { projectId, taskId, runId: fresh.runId, before: null }), { status: 'unavailable' })
  }
  assert.deepEqual(history.runs.map(run => run.receipt), [...knownReceipts, isolated.receipt])
  return { continuedOriginalSession: true, distinctRuns: true, modelRequests: finalRequestCount, freshMaterialsOnly: true,
    staleLocalSessionRejected: true, missingSessionRejected: true,
    ...(resumeCompacted && { contextOverflowRecovered: true, originalRunPreserved: true, continuedAfterRestart: true }),
    ...(runUsageProbe && { usageAfterRestart: true, missingUsageUnavailable: true }) }
}

async function verifyResumedRunUsage(projectId, taskId, runs) {
  for (const [index, run] of runs.entries()) {
    const args = { projectId, taskId, runId: run.runId, before: null }
    const usage = await server.rpc('runUsage', args)
    assert.equal(usage.status, 'observed')
    assert.equal(usage.nextBefore, null)
    assert.equal(usage.records.length, 1)
    const [record] = usage.records
    assert.ok(record.seq < run.lastEvent.seq)
    assert.equal(record.provider, 'deepseek-official')
    assert.equal(record.model, 'deepseek-v4-pro')
    assert.equal(record.usageSource, 'unknown')
    assert.equal(record.outcome, 'completed')
    assert.equal(record.usage.kind, 'adapter-reported')
    assert.equal(record.usage.tokens.inputTokens, usageReplay.inputTokens + index)
    assert.equal(record.usage.tokens.outputTokens, usageReplay.outputTokens)
    assert.equal(record.usage.tokens.measurement, 'provider-reported')
    assert.deepEqual(await server.rpc('runUsage', { ...args, before: record.seq }), { status: 'observed', records: [], nextBefore: null })
    await assert.rejects(server.rpc('runUsage', { ...args, taskId: randomUUID() }), /unknown Run/)
  }
  const { verifyRunUsageHistory } = await import('./taskboard-browser.mjs')
  await verifyRunUsageHistory(server.url, server.cookie, usageReplay)
}

function encodeBackup(document) {
  const { format, version, createdAt, domainVersion, payload } = document
  const sha256 = createHash('sha256').update(JSON.stringify([format, version, createdAt, domainVersion, payload])).digest('hex')
  return JSON.stringify({ ...document, sha256 })
}

async function verifyAcceptedCodelyBackup(ids, first, next, pick) {
  const { inspectNativeResubmission, verifyCodelyRunUsage } = await import('./taskboard-browser.mjs')
  await inspectNativeResubmission(server.url, server.cookie, /Revised native delivery/, { accept: true })
  const accepted = await server.rpc('detail', ids)
  assert.equal(accepted.task.status, 'done')
  const acceptedReviews = accepted.reviews.filter(row => row.verdict === 'accept')
  assert.equal(acceptedReviews.length, 1)
  const handoff = JSON.parse(await server.rpc('exportHandoff', { projectId: ids.projectId }))
  const originalRuns = [first, next]
  const usageByRun = runs => new Map(runs.map(row => [row.runId, row.nativeUsage]))
  assert.equal(handoff.runs.length, originalRuns.length)
  assert.deepEqual(usageByRun(handoff.runs), usageByRun(originalRuns))
  const archivePath = join(root, 'accepted-codely-backup.json')
  await writeFile(archivePath, await server.rpc('exportBackup', {}), { mode: 0o600 })
  await server.stop()
  for (const directory of ['codely-home', 'sessions']) {
    await rename(join(root, directory), join(root, directory + '-exported'))
    await assert.rejects(stat(join(root, directory)), { code: 'ENOENT' })
  }
  server = await boot(false, join(root, 'codely-usage-receiver'))
  const archive = await readFile(archivePath, 'utf8')
  const wrongSource = JSON.parse(archive)
  wrongSource.payload.runs.find(row => row.admission.runId === next.runId).nativeUsage.source = 'acp-prompt'
  await assert.rejects(server.rpc('restoreBackup', { archive: encodeBackup(wrongSource) }), /invalid native usage owner/)
  const missingReceipt = JSON.parse(archive)
  delete missingReceipt.payload.runs.find(row => row.admission.runId === first.runId).codelyCheckpoint
  await assert.rejects(server.rpc('restoreBackup', { archive: encodeBackup(missingReceipt) }), /invalid native usage owner/)
  assert.deepEqual(await server.rpc('listProjects', {}), [])
  await server.rpc('restoreBackup', { archive })
  const restored = await server.rpc('detail', ids)
  assert.equal(restored.task.status, 'done')
  assert.deepEqual(restored.reviews, accepted.reviews)
  assert.deepEqual(restored.deliveries, accepted.deliveries)
  assert.deepEqual(restored.runs.map(pick), originalRuns.map(pick))
  assert.ok(restored.runs.every(run => run.sessionNotIncluded))
  const label = await verifyCodelyRunUsage(server.url, server.cookie, next.nativeUsage, { previousUsage: first.nativeUsage, freshHost: true })
  assert.equal(native.requests.length, 2)
  return { restoredRuns: restored.runs.map(pick), acceptedReviews: 1, oldSessionsAbsent: true,
    wrongSourceRejected: true, missingReceiptRejected: true, currentLabel: label, previousUsageVisible: true,
    archiveSha256: createHash('sha256').update(archive).digest('hex') }
}

async function verifyProjectMemory() {
  const { verifyProjectMemoryPage } = await import('./taskboard-browser.mjs')
  const notes = { first: 'Retain the former build entry', second: 'Keep the JSON export deterministic' }
  let projectId
  let taskId
  await verifyProjectMemoryPage(server.url, server.cookie, await realpath(projectRoot), notes, async () => {
    const [project] = await server.rpc('listProjects', {})
    projectId = project.id
    const [task] = await server.rpc('listTasks', { projectId, includeArchived: false })
    taskId = task.id
    const args = { projectId, expectedRevision: 1, text: notes.second }
    const changed = { revision: 2, text: notes.second }
    assert.deepEqual(await server.rpc('setProjectMemory', args), changed)
    assert.deepEqual(await server.rpc('setProjectMemory', args), changed)
    await assert.rejects(server.rpc('setProjectMemory', { ...args, text: 'Outdated edit' }), /project memory version conflict/)
    const request = { projectId, taskId, commandId: randomUUID(), expectedVersion: task.version, previousRun: null,
      confirmation: await server.rpc('inspectProject', { projectId }), materials: [], confirmedProjectMemoryRevision: 1 }
    await assert.rejects(server.rpc('startRun', { request }), /project memory changed/)
    assert.equal(modelRequests.length, 0)
  })
  const ids = { projectId, taskId }
  const [run] = (await server.rpc('detail', ids)).runs
  const runArgs = { ...ids, runId: run.runId }
  const spec = await server.rpc('runTaskSpec', runArgs)
  assert.deepEqual(spec.input.projectMemory, { revision: 2, text: notes.second })
  assert.equal(modelRequests.length, 2)
  const input = JSON.stringify(spec.input)
  assert.ok(JSON.parse(modelRequests[0]).messages.some(message => message.role === 'user' && (
    message.content === input || Array.isArray(message.content) && message.content.some(block => block.type === 'text' && block.text === input)
  )))
  assert.ok(!modelRequests[0].includes(notes.first))
  assert.ok(!modelRequests[1].includes('projectMemory') && !modelRequests[1].includes(notes.second))

  const other = randomUUID()
  await server.rpc('createProject', { request: { commandId: randomUUID(), expectedVersion: 0,
    project: { id: other, root: projectRoot, title: 'Separate project' } } })
  assert.equal((await server.rpc('executionRoute', { projectId: other })).projectMemory, undefined)
  const exact = '汉'.repeat(1365) + 'x'
  await server.rpc('setProjectMemory', { projectId: other, expectedRevision: 0, text: exact })
  await assert.rejects(server.rpc('setProjectMemory', { projectId: other, expectedRevision: 1, text: exact + 'x' }), /4096 UTF-8 bytes/)
  assert.deepEqual(await server.rpc('setProjectMemory', { projectId, expectedRevision: 2, text: '' }), { revision: 3, text: '' })
  const archive = await server.rpc('exportBackup', {})
  await server.stop()
  server = await boot(true, join(root, 'project-memory-restored'))
  const bad = JSON.parse(archive)
  bad.payload.runs.find(item => item.admission.runId === run.runId).admission.projectMemory.revision = 1
  await assert.rejects(server.rpc('restoreBackup', { archive: encodeBackup(bad) }), /inconsistent Run authorization/)
  await server.rpc('restoreBackup', { archive })
  assert.deepEqual((await server.rpc('executionRoute', { projectId })).projectMemory, { revision: 3, text: '' })
  assert.deepEqual((await server.rpc('executionRoute', { projectId: other })).projectMemory, { revision: 1, text: exact })
  assert.deepEqual(await server.rpc('runTaskSpec', runArgs), spec)
  assert.equal(modelRequests.length, 2)
  return { selectedRevision: 2, staleRejected: true, excludedByDefault: true, projectScope: true,
    multibyteLimit: true, committedSnapshotRestored: true, modelRequests: 2 }
}

async function verifyRunContext() {
  const { verifyRunContextPage } = await import('./taskboard-browser.mjs')
  const materials = {
    oversized: { reference: 'too-large.txt', text: '汉'.repeat(950) },
    first: { reference: 'first.txt', text: 'Use the original fixture order' },
    second: { reference: 'second.txt', text: 'Keep the continuation concise' },
    third: { reference: 'third.txt', text: 'Use only the confirmed history excerpt' },
  }
  let ids
  let checked
  let historyPreview
  await verifyRunContextPage(server.url, server.cookie, await realpath(projectRoot), materials, async () => {
    const [project] = await server.rpc('listProjects', {})
    const [task] = await server.rpc('listTasks', { projectId: project.id, includeArchived: false })
    ids = { projectId: project.id, taskId: task.id }
    const { provider, model } = await server.rpc('executionRoute', { projectId: project.id })
    const request = { ...ids, expectedVersion: task.version, previousRun: null, confirmedRoute: { provider, model },
      materials: [materials.first] }
    checked = await server.rpc('previewRunInput', { request })
    assert.equal(checked.maxBytes, 2048)
    assert.equal(checked.inputBytes, Buffer.byteLength(JSON.stringify(checked.input)))
    await assert.rejects(server.rpc('previewRunInput', { request: { ...request, confirmedRoute: { provider, model: 'other-model' } } }),
      /SDK provider or model changed/)
    const exact = { ...materials.first, text: materials.first.text + 'x'.repeat(2048 - checked.inputBytes) }
    const atLimit = await server.rpc('previewRunInput', { request: { ...request, materials: [exact] } })
    assert.equal(atLimit.inputBytes, 2048)
    assert.ok(atLimit.confirmation)
    const above = await server.rpc('previewRunInput', { request: { ...request, materials: [{ ...exact, text: exact.text + '汉' }] } })
    assert.equal(above.inputBytes, 2051)
    assert.equal(above.confirmation, null)
    assert.equal(above.input, null)
    const confirmation = await server.rpc('inspectProject', { projectId: project.id })
    await assert.rejects(server.rpc('startRun', { request: { ...request, commandId: randomUUID(), confirmation,
      confirmedInput: checked.confirmation, materials: [{ ...materials.first, text: 'Changed after preview' }] } }), /differs from the Run preview/)
    assert.equal(modelRequests.length, 0)
    assert.equal((await server.rpc('detail', ids)).runs.length, 0)
  }, async () => {
    const { task, runs } = await server.rpc('detail', ids)
    const source = runs.at(-1)
    const request = { ...ids, expectedVersion: task.version, previousRun: source.runId, mode: 'fresh',
      confirmedRoute: source.route, includePreviousHistory: true, materials: [materials.third] }
    historyPreview = await server.rpc('previewRunInput', { request })
    assert.ok(historyPreview.confirmation)
    assert.equal(historyPreview.input.previousHistory.capturedThroughSeq, source.lastEvent.seq)
    assert.equal(historyPreview.input.previousHistory.sessionId, source.sessionId)
    assert.ok(historyPreview.input.previousHistory.omittedBytes > 0)
    assert.ok(historyPreview.inputBytes <= 2048)
    await assert.rejects(server.rpc('previewRunInput', { request: { ...request, mode: 'resume' } }), /fresh SDK Session/)
    const confirmation = await server.rpc('inspectProject', { projectId: ids.projectId })
    const start = { ...request, commandId: randomUUID(), confirmation, confirmedInput: historyPreview.confirmation }
    const sourceDir = join(root, 'sessions', source.sessionId)
    const stored = join(root, 'withheld-reference-source')
    await rename(sourceDir, stored)
    try {
      await assert.rejects(server.rpc('startRun', { request: start }), /original Session is missing/)
      await writeSessionCopy(stored, sourceDir, source.sessionId, events => events.slice(0, source.lastEvent.seq))
      await assert.rejects(server.rpc('startRun', { request: start }), /recorded Session position/)
      await rename(sourceDir, join(root, 'shortened-reference-source'))
      await writeSessionCopy(stored, sourceDir, source.sessionId, events => events.map(event => event.type === 'assistant/message'
        ? JSON.parse(JSON.stringify(event).replaceAll('Retain final historical finding', 'History text changed after confirmation'))
        : event))
      await assert.rejects(server.rpc('startRun', { request: start }), /differs from the Run preview/)
      await rename(sourceDir, join(root, 'changed-reference-text'))
    } finally {
      await rm(sourceDir, { recursive: true, force: true })
      await rename(stored, sourceDir)
    }
    assert.equal(modelRequests.length, 2)
    assert.equal((await server.rpc('detail', ids)).runs.length, 2)
  })
  const [previous, next, fresh] = (await server.rpc('detail', ids)).runs
  assert.equal(next.sessionId, previous.sessionId)
  assert.equal(next.previousCheckpoint.runId, previous.runId)
  assert.equal(next.previousCheckpoint.receipt, previous.receipt)
  const firstSpec = await server.rpc('runTaskSpec', { ...ids, runId: previous.runId })
  const nextArgs = { ...ids, runId: next.runId }
  const nextSpec = await server.rpc('runTaskSpec', nextArgs)
  const freshArgs = { ...ids, runId: fresh.runId }
  const freshSpec = await server.rpc('runTaskSpec', freshArgs)
  assert.deepEqual(firstSpec.input, checked.input)
  assert.deepEqual(firstSpec.inputBudget, { inputBytes: checked.inputBytes, maxBytes: checked.maxBytes })
  assert.deepEqual(nextSpec.input.materials, [materials.second])
  assert.notEqual(fresh.sessionId, next.sessionId)
  assert.deepEqual(freshSpec.input, historyPreview.input)
  assert.equal(modelRequests.length, 3)
  const userTexts = body => JSON.parse(body).messages.filter(message => message.role === 'user')
    .flatMap(message => typeof message.content === 'string' ? [message.content] : message.content.filter(block => block.type === 'text').map(block => block.text))
  assert.ok(userTexts(modelRequests[0]).includes(JSON.stringify(checked.input)))
  assert.ok(userTexts(modelRequests[1]).includes(JSON.stringify(checked.input)))
  assert.ok(userTexts(modelRequests[1]).includes(JSON.stringify(nextSpec.input)))
  assert.deepEqual(userTexts(modelRequests[2]).filter(text => text.startsWith('{"title":')), [JSON.stringify(freshSpec.input)])
  const archive = await server.rpc('exportBackup', {})
  await server.stop()
  await rename(join(root, 'sessions', next.sessionId), join(root, 'archive-source-excluded'))
  server = await boot(true, join(root, 'run-context-restored'))
  const altered = JSON.parse(archive)
  altered.payload.runs.find(run => run.admission.runId === next.runId).admission.confirmedInput.maxBytes++
  await assert.rejects(server.rpc('restoreBackup', { archive: encodeBackup(altered) }), /inconsistent Run authorization/)
  const changed = JSON.parse(archive)
  changed.payload.runs.find(run => run.admission.runId === fresh.runId).admission.previousHistory.omittedBytes++
  await assert.rejects(server.rpc('restoreBackup', { archive: encodeBackup(changed) }), /inconsistent Run authorization/)
  await server.rpc('restoreBackup', { archive })
  assert.deepEqual(await server.rpc('runTaskSpec', nextArgs), nextSpec)
  assert.deepEqual(await server.rpc('runTaskSpec', freshArgs), freshSpec)
  const detail = await server.rpc('detail', ids)
  const planned = await server.rpc('planTask', { request: { ...ids, commandId: randomUUID(), expectedVersion: detail.task.version } })
  await server.stop()
  const deployment = JSON.parse(await readFile(executionPatch, 'utf8'))
  deployment[0].config.execution.model = 'deepseek-v4-flash'
  await writeFile(executionPatch, JSON.stringify(deployment))
  server = await boot(true, join(root, 'run-context-restored'))
  const compiled = await server.rpc('previewRunInput', { request: { ...ids, expectedVersion: planned.version, previousRun: fresh.runId,
    confirmedRoute: { provider: 'deepseek-official', model: 'deepseek-v4-flash' }, includePreviousHistory: true, materials: [] } })
  assert.equal(compiled.maxBytes, 1024)
  assert.ok(compiled.confirmation && compiled.inputBytes <= compiled.maxBytes)
  return { contextBudget: checked.maxBytes, changedInputRejected: true, exactPreviewDispatched: true,
    originalSessionContinued: true, freshHistorySelected: true, missingAndWrongPositionRejected: true, restored: true,
    changedHistoryRejected: true, recompiledAfterModelChange: true, modelRequests: modelRequests.length }
}

async function verifyUpgrade(oldCli) {
  const projectId = randomUUID(), taskId = randomUUID()
  const command = expectedVersion => ({ projectId, taskId, commandId: randomUUID(), expectedVersion })
  await server.rpc('createProject', { request: { commandId: randomUUID(), expectedVersion: 0,
    project: { id: projectId, title: 'Upgrade rehearsal', root: projectRoot } } })
  const requirements = { title: 'Upgrade rehearsal', description: 'Original goal', acceptance: ['Keep prior revisions'], priority: 'normal', labels: [] }
  const create = { ...command(0), requirements }
  const created = await server.rpc('createTask', { request: create })
  const edit = { ...command(1), requirements: { ...requirements, description: 'Clarified goal' } }
  await server.rpc('editTask', { request: edit })
  await server.rpc('comment', { request: { ...command(2), text: 'Reviewed on the earlier build' } })
  const detail = () => server.rpc('detail', { projectId, taskId })
  const before = await detail()
  assert.equal(before.revisions.length, 2)
  assert.equal(before.activity.length, 3)
  await server.stop()
  server = undefined
  const checksum = async path => createHash('sha256').update(await readFile(path)).digest('hex')
  const original = await checksum(database)
  const source = join(root, 'home', 'taskboard')
  const upgraded = join(root, 'upgrade-home'), rollback = join(root, 'rollback-home')
  for (const home of [upgraded, rollback]) {
    await cp(source, join(home, 'taskboard'), { recursive: true, errorOnExist: true, force: false })
    assert.equal(await checksum(join(home, 'taskboard', 'tasks.sqlite')), original)
  }
  server = await boot(false, upgraded)
  const checkHistory = async () => {
    const current = await detail()
    assert.deepEqual(current.task, before.task)
    assert.deepEqual(current.revisions, before.revisions)
    assert.deepEqual(current.activity, before.activity)
    assert.deepEqual(await server.rpc('createTask', { request: create }), created)
  }
  await checkHistory()
  const update = { ...command(before.task.version), requirements: { ...edit.requirements, riskLevel: 'high' } }
  const changed = await server.rpc('editTask', { request: update })
  await server.stop()
  server = undefined
  server = await boot(false, upgraded)
  const after = await detail()
  assert.equal(after.task.riskLevel, 'high')
  assert.deepEqual(after.revisions.slice(0, 2), before.revisions)
  assert.equal(after.revisions.length, 3)
  assert.deepEqual(await server.rpc('editTask', { request: update }), changed)
  await server.stop()
  server = undefined
  server = await boot(false, rollback, {}, oldCli)
  await checkHistory()
  assert.equal(await checksum(database), original)
  return { oldRevisions: before.revisions.length, oldActivities: before.activity.length, upgradedRevisions: after.revisions.length,
    oldCommandReplayed: true, upgradedCommandReplayed: true, rollbackFromStoppedCopy: true, originalDatabaseUntouched: true }
}

async function writeSessionCopy(original, destination, sessionId, select) {
  const { Context } = await import('@deepseek-ai/cordis')
  const { default: JsonlSessionPersistence } = await import('@deepseek-ai/dsh-session-persistence-jsonl')
  const source = new Context()
  const target = new Context()
  try {
    await source.plugin(JsonlSessionPersistence, { root: join(original, 'sessions') })
    await target.plugin(JsonlSessionPersistence, { root: join(destination, 'sessions') })
    const reader = await source.sessionPersistence.open(sessionId, 'read')
    try {
      const { events } = await reader.read(0)
      const writer = await target.sessionPersistence.create(reader.header)
      try {
        await writer.append(select(structuredClone(events)))
      } finally {
        await writer.close()
      }
    } finally {
      await reader.close()
    }
  } finally {
    await Promise.all([source.fiber.dispose(), target.fiber.dispose()])
  }
}

async function verifyBackup(projectId, confirmation) {
  const { downloadTaskboardBackup, restoreTaskboardBackup, startFreshAfterRestore } = await import('./taskboard-browser.mjs')
  await verifyDelivery(server.rpc, projectId, confirmation)
  const requestsBeforeRestore = modelRequests.length
  await server.stop()
  await writeExecutionPatch(undefined)
  server = await boot(true)
  const inspected = await server.rpc('inspectProject', { projectId })
  const pending = await createStartRequest(server.rpc, projectId, inspected, 'Remain queued before backup')
  const queued = await server.rpc('startRun', { request: pending })
  const snapshot = await downloadTaskboardBackup(server.url, server.cookie)
  const document = JSON.parse(snapshot)
  assert.equal(document.version, 1)
  assert.equal(document.payload.includesSessions, false)
  assert.deepEqual(document.payload.queue, [queued.runId])
  assert.doesNotMatch(snapshot, /processScope|DEEPSEEK_API_KEY|local-fixture/)
  const handoff = JSON.parse(await server.rpc('exportHandoff', { projectId }))
  assert.equal(handoff.format, 'dsh-taskboard-handoff')
  assert.equal(handoff.reviews.length, 2)
  assert.equal(handoff.deliveries.length, 2)
  assert.equal(handoff.runs.length, 3)
  assert.doesNotMatch(JSON.stringify(handoff), /processScope|DEEPSEEK_API_KEY|local-fixture/)
  const reviewed = document.payload.tasks.find(record => record.task.status === 'done').task
  const reviewBefore = await server.rpc('detail', { projectId, taskId: reviewed.id })
  const acceptedDeliveryId = reviewBefore.reviews.find(review => review.verdict === 'accept').deliveryId
  const returnedDeliveryId = reviewBefore.reviews.find(review => review.verdict === 'return').deliveryId
  const readSpecs = runs => Promise.all(runs.map(run => server.rpc('runTaskSpec', { projectId, taskId: reviewed.id, runId: run.runId })))
  const specsBefore = await readSpecs(reviewBefore.runs)
  await assert.rejects(server.rpc('runTaskSpec', { projectId, taskId: pending.taskId, runId: specsBefore[0].runId }), /unknown Run input/)
  await assert.rejects(server.rpc('runTaskSpec', { projectId: randomUUID(), taskId: reviewed.id, runId: specsBefore[0].runId }), /unknown Run input/)
  assert.deepEqual(reviewBefore.runs.map(run => run.authorization.routeSelection), ['deployment-default', 'operator-confirmed'])
  for (const run of reviewBefore.runs) {
    assert.equal(run.authorization.commandId, run.runId)
    assert.deepEqual(handoff.runs.find(item => item.runId === run.runId).authorization, run.authorization)
  }
  await server.stop()
  await writeExecutionPatch(`http://127.0.0.1:${model.address().port}`)
  const targetHome = join(root, 'restored-home')
  server = await boot(true, targetHome)
  const restore = archive => server.rpc('restoreBackup', { archive })
  await assert.rejects(restore(snapshot.replace('Remain queued before backup', 'Corrupt one byte')), /checksum/)
  await assert.rejects(restore(JSON.stringify({ ...document, version: 9 })), /expected 1/i)
  const duplicate = structuredClone(document)
  duplicate.payload.tasks.push(duplicate.payload.tasks[0])
  await assert.rejects(restore(encodeBackup(duplicate)), /duplicate record IDs/)
  const checkRunHistory = async (change, message = /invalid Run history/) => {
    const copy = structuredClone(document)
    const task = copy.payload.tasks.find(entry => entry.task.id === reviewed.id)
    const [first, retry] = task.activity.filter(entry => entry.action === 'run-requested')
      .map(entry => copy.payload.runs.find(run => run.admission.runId === entry.runId))
    const waiting = copy.payload.runs.find(run => run.admission.runId === queued.runId)
    change(first, retry, task, waiting)
    await assert.rejects(restore(encodeBackup(copy)), message)
  }
  await checkRunHistory((first, retry) => { first.exitEvidence = retry.exitEvidence }, /exit evidence does not belong/)
  await checkRunHistory((first, _retry, _task, waiting) => {
    waiting.exitEvidence = { ...first.exitEvidence, runtimeId: waiting.admission.runtimeId }
  }, /exit evidence does not belong/)
  await checkRunHistory((first, retry) => { retry.generation = first.generation }, /duplicate Run lease generations/)
  await checkRunHistory((first, retry) => {
    [first.generation, retry.generation] = [retry.generation, first.generation]
  }, /lease generations are out of order/)
  const changedInput = structuredClone(document)
  const oldRun = changedInput.payload.runs.find(run => run.admission.taskId === reviewed.id && run.taskRevision === 1)
  oldRun.input.description = reviewed.description.trim()
  await assert.rejects(restore(encodeBackup(changedInput)), /Run input does not match its requirements revision/)
  const lostConstraint = structuredClone(document)
  delete lostConstraint.payload.runs.find(run => run.admission.taskId === reviewed.id && run.taskRevision === 2).input.constraints
  await assert.rejects(restore(encodeBackup(lostConstraint)), /Run input does not match its requirements revision/)
  const wrongBaseline = structuredClone(document)
  wrongBaseline.payload.runs.find(run => run.admission.taskId === reviewed.id).admission.workspace.baseline = 'different baseline'
  await assert.rejects(restore(encodeBackup(wrongBaseline)), /Run workspace differs from its plan/)
  const wrongWorkflow = structuredClone(document)
  wrongWorkflow.payload.runs.find(run => run.admission.taskId === reviewed.id && run.taskRevision === 2).input.workflow.steps.reverse()
  await assert.rejects(restore(encodeBackup(wrongWorkflow)), /Run input does not match its requirements revision/)
  const wrongRisk = structuredClone(document)
  wrongRisk.payload.runs.find(run => run.admission.taskId === reviewed.id && run.taskRevision === 2).input.riskLevel = 'high'
  await assert.rejects(restore(encodeBackup(wrongRisk)), /Run input does not match its requirements revision/)
  const missingReferencedCheck = structuredClone(document)
  delete missingReferencedCheck.payload.deliveries.find(delivery => delivery.id === returnedDeliveryId).code.gitDiffCheck
  await assert.rejects(restore(encodeBackup(missingReferencedCheck)), /unknown delivery check/)
  const missingCheck = structuredClone(document)
  delete missingCheck.payload.deliveries.find(delivery => delivery.id === acceptedDeliveryId).code.gitDiffCheck
  await assert.rejects(restore(encodeBackup(missingCheck)), /inconsistent project check evidence/)
  const wrongExit = structuredClone(document)
  wrongExit.payload.deliveries.find(delivery => delivery.id === acceptedDeliveryId).code.gitDiffObservation.exitCode = 0
  await assert.rejects(restore(encodeBackup(wrongExit)), /inconsistent project check evidence/)
  const missingReason = structuredClone(document)
  missingReason.payload.reviews.find(review => review.verdict === 'accept').feedback = ''
  await assert.rejects(restore(encodeBackup(missingReason)), /unsuccessful project check requires a reason/)
  const missingRevision = structuredClone(document)
  missingRevision.payload.runs.find(run => run.admission.runId === queued.runId).taskRevision++
  await assert.rejects(restore(encodeBackup(missingRevision)), /Run input does not match its requirements revision/)
  const wrongAdmission = structuredClone(document)
  const admission = wrongAdmission.payload.tasks.find(entry => entry.task.id === reviewed.id).activity
    .find(item => item.action === 'run-requested' && item.revision === 1)
  admission.revision = 2
  await assert.rejects(restore(encodeBackup(wrongAdmission)), /invalid Run metadata/)
  const wrongAuthorization = structuredClone(document)
  const recorded = wrongAuthorization.payload.runs.find(run => run.admission.runId === reviewBefore.runs[0].runId)
  recorded.admission.authorization.routeSelection = 'operator-confirmed'
  await assert.rejects(restore(encodeBackup(wrongAuthorization)), /inconsistent Run authorization/)
  await checkRunHistory((_first, retry) => { retry.admission.previousRun = null })
  await checkRunHistory((first, retry) => { first.admission.previousRun = retry.admission.runId })
  await checkRunHistory((_first, retry) => { retry.admission.mode = 'resume' })
  await checkRunHistory((first, retry) => { retry.admission.session = first.admission.session })
  await checkRunHistory((first, _retry, task) => { task.latestRun = first.admission.runId })
  const ambiguous = structuredClone(document)
  const history = ambiguous.payload.tasks.find(entry => entry.task.id === reviewed.id).revisions
  history.push(history[0])
  await assert.rejects(restore(encodeBackup(ambiguous)), /invalid requirements history/)
  const changedTask = structuredClone(document)
  changedTask.payload.tasks.find(entry => entry.task.id === reviewed.id).task.acceptance = ['Changed after review']
  await assert.rejects(restore(encodeBackup(changedTask)), /invalid requirements history/)
  const wrongEvidence = structuredClone(document)
  wrongEvidence.payload.deliveries.find(delivery => delivery.id === acceptedDeliveryId).verification[0].criterion = 'Unrelated criterion'
  await assert.rejects(restore(encodeBackup(wrongEvidence)), /cover every original acceptance criterion/)
  const missingWaiver = structuredClone(document)
  missingWaiver.payload.reviews.find(review => review.verdict === 'accept').waivers = []
  await assert.rejects(restore(encodeBackup(missingWaiver)), /requires a human waiver/)
  const missingFeedback = structuredClone(document)
  missingFeedback.payload.reviews.find(review => review.verdict === 'return').feedback = ' '
  await assert.rejects(restore(encodeBackup(missingFeedback)), /returning a delivery requires feedback/)
  const checkReviewHistory = async (change, expected = /inconsistent review history/) => {
    const copy = structuredClone(document)
    const history = copy.payload.tasks.find(entry => entry.task.id === reviewed.id)
    const decisions = history.activity.filter(entry => entry.action === 'accepted' || entry.action === 'returned')
    const returned = copy.payload.reviews.find(review => review.commandId === decisions[0].commandId)
    const retry = copy.payload.runs.find(run => run.admission.taskId === reviewed.id && run.taskRevision === 2)
    change({ history, decisions, returned, retry })
    await assert.rejects(restore(encodeBackup(copy)), expected)
  }
  await checkReviewHistory(({ retry }) => { retry.input.reviewFeedback = 'Different retry instructions' }, /inconsistent Run authorization/)
  await checkReviewHistory(({ returned }) => { returned.feedback = 'Different review decision' })
  await checkReviewHistory(({ decisions }) => { decisions[1].actor = 'runtime' })
  await checkReviewHistory(({ decisions, history }) => { history.activity.push(decisions[1]) })
  const missingAcceptance = structuredClone(document)
  missingAcceptance.payload.tasks.find(entry => entry.task.id === reviewed.id).lastReview = null
  await assert.rejects(restore(encodeBackup(missingAcceptance)), /completed task has no matching acceptance/)
  assert.deepEqual(await server.rpc('listProjects', {}), [])
  await restoreTaskboardBackup(server.url, server.cookie, snapshot)
  await assert.rejects(restore(snapshot), /empty Taskboard database/)
  const { runs: [canceled] } = await server.rpc('detail', { projectId, taskId: pending.taskId })
  assert.equal(canceled.state, 'canceled')
  assert.equal(canceled.inputAttemptedAt, null)
  assert.equal(canceled.receipt, null)
  assert.equal(modelRequests.length, requestsBeforeRestore)
  const detail = await server.rpc('detail', { projectId, taskId: reviewed.id })
  assert.deepEqual(detail.revisions, reviewBefore.revisions)
  const savedInputs = await Promise.all(detail.runs.map(run => server.rpc('runInput', { projectId, taskId: reviewed.id, runId: run.runId })))
  assert.deepEqual(await readSpecs(detail.runs), specsBefore)
  assert.deepEqual(specsBefore.map(spec => spec.input), savedInputs)
  assert.deepEqual(specsBefore.map(spec => [spec.revision, spec.taskId, spec.workspace.baseline]),
    detail.runs.map(run => [run.revision, reviewed.id, confirmation.head]))
  assert.equal(savedInputs[0].reviewFeedback, null)
  assert.equal(savedInputs[1].reviewFeedback, detail.reviews[0].feedback)
  assert.equal(savedInputs[0].riskLevel, undefined)
  assert.equal(savedInputs[1].riskLevel, 'low')
  assert.equal(savedInputs[0].workflow, undefined)
  assert.deepEqual(savedInputs[1].workflow, { template: 'task.standard.v1', steps: ['Inspect the sealed change', 'Record verification'] })
  assert.equal(savedInputs[0].constraints, undefined)
  assert.equal(savedInputs[1].constraints, 'Keep the notes filename')
  assert.equal(modelRequests.length, requestsBeforeRestore)
  assert.deepEqual(detail.reviews.map(review => {
    const delivery = detail.deliveries.find(item => item.id === review.deliveryId)
    const run = detail.runs.find(item => item.runId === delivery.runId)
    return [review.verdict, review.revision, delivery.revision, run.revision]
  }), [['return', 1, 1, 1], ['accept', 2, 2, 2]])
  assert.deepEqual(detail.task, reviewBefore.task)
  assert.deepEqual(detail.reviews, reviewBefore.reviews)
  assert.deepEqual(detail.deliveries, reviewBefore.deliveries)
  assert.deepEqual(detail.runs.map(run => run.sessionNotIncluded), [true, true])
  const fallbackTask = document.payload.tasks.find(record => record.task.status === 'blocked').task
  const id = { projectId: fallbackTask.projectId, taskId: fallbackTask.id }
  const { runs: [prior] } = await server.rpc('detail', id)
  const plan = await server.rpc('planTask', { request: { ...id, commandId: randomUUID(), expectedVersion: fallbackTask.version } })
  const directory = await server.rpc('inspectPriorWorkspace', { ...id, priorRun: prior.runId })
  const session = join(root, 'sessions', prior.sessionId)
  const savedSession = join(root, 'saved-original-session')
  await rename(session, savedSession)
  const request = { ...id, commandId: randomUUID(), expectedVersion: plan.version, previousRun: prior.runId,
    confirmation: directory, materials: [{ reference: 'prior.txt', text: 'Only in the recovered Session' }], mode: 'resume' }
  await assert.rejects(server.rpc('startRun', { request }), /backup did not include the prior Session/)
  assert.equal(modelRequests.length, requestsBeforeRestore)
  const savedRoot = join(savedSession, 'sessions')
  const projectDir = (await readdir(savedRoot, { withFileTypes: true })).find(entry => entry.isDirectory())
  assert.ok(projectDir, 'the original Run has a project directory in its Session store')
  const artifact = join(savedRoot, projectDir.name, prior.sessionId)
  const log = (await readdir(artifact)).find(name => /^session\.v\d+\.jsonl(?:\.zstd)?$/.test(name))
  assert.ok(log, 'the shipped SDK writes a versioned Session log')
  const compressed = log.endsWith('.zstd')
  const originalBytes = await readFile(join(artifact, log))
  const originalLog = (compressed ? zstdDecompressSync(originalBytes) : originalBytes).toString('utf8')
  const newline = originalLog.indexOf('\n')
  const header = JSON.parse(originalLog.slice(0, newline))
  const futureDir = join(session, 'sessions', projectDir.name, prior.sessionId)
  await mkdir(futureDir, { recursive: true })
  const futureLog = join(futureDir, log.replace(`v${header.version}`, `v${header.version + 1}`))
  const futureText = JSON.stringify({ ...header, version: header.version + 1 }) + originalLog.slice(newline)
  const futureBytes = compressed ? zstdCompressSync(futureText, { params: { [zstdOptions.ZSTD_c_checksumFlag]: 1 } }) : Buffer.from(futureText)
  await writeFile(futureLog, futureBytes)
  await assert.rejects(server.rpc('startRun', { request }), /newer harness|uses log format/i)
  assert.deepEqual(await readFile(futureLog), futureBytes)
  assert.deepEqual(await readFile(join(artifact, log)), originalBytes)
  assert.equal(modelRequests.length, requestsBeforeRestore)
  await rename(session, join(root, 'rejected-future-session'))
  await writeSessionCopy(savedSession, session, prior.sessionId, events => {
    const position = events.findIndex(event => event.seq === prior.lastEvent.seq)
    assert.ok(position > 0)
    return events.slice(0, position)
  })
  await assert.rejects(server.rpc('startRun', { request }), /recorded Session position/)
  await rename(session, join(root, 'earlier-session'))
  await writeSessionCopy(savedSession, session, prior.sessionId, events => {
    const input = events.filter(event => event.type === 'agent/inbox/spliced').flatMap(event => event.data.inserted)
      .find(message => message.id === prior.receipt)
    assert.ok(input)
    input.content[0].text = 'Other input in this copy'
    return events
  })
  await assert.rejects(server.rpc('startRun', { request }), /recorded input receipt/)
  assert.equal((await server.rpc('detail', id)).runs.length, 1)
  assert.equal(modelRequests.length, requestsBeforeRestore)
  await rename(session, join(root, 'rejected-old-session'))
  await rename(savedSession, session)
  const continued = await server.rpc('startRun', { request })
  const completed = await pollRun(server.rpc, id.projectId, id.taskId, run => run.runId === continued.runId && run.state === 'finished')
  assert.equal(completed.sessionId, prior.sessionId)
  assert.ok(completed.receipt && completed.receipt !== prior.receipt)
  assert.equal(modelRequests.length, requestsBeforeRestore + 1)
  await server.stop()
  server = await boot(true, targetHome)
  assert.equal((await server.rpc('detail', { projectId, taskId: reviewed.id })).task.status, 'done')
  const secondBackup = await server.rpc('exportBackup', {})
  await server.stop()
  const { Context } = await import('@deepseek-ai/cordis')
  const { default: JsonlSessionPersistence } = await import('@deepseek-ai/dsh-session-persistence-jsonl')
  const ctx = new Context()
  try {
    await ctx.plugin(JsonlSessionPersistence, { root: join(session, 'sessions') })
    const reader = await ctx.sessionPersistence.open(prior.sessionId, 'read')
    try {
      assert.equal(reader.header.cwd, prior.workspace)
      const { events } = await reader.read(0)
      const inputs = events.filter(event => event.type === 'agent/inbox/spliced' && event.data.target === 'next-turn')
        .flatMap(event => event.data.inserted.filter(message => message.source?.kind === 'user').map(message => message.id))
      assert.deepEqual(inputs, [prior.receipt, completed.receipt])
    } finally {
      await reader.close()
    }
  } finally {
    await ctx.fiber.dispose()
  }
  await rename(session, savedSession)
  server = await boot(true, join(root, 'second-restored-home'))
  assert.deepEqual(await server.rpc('listProjects', {}), [])
  const changedRoute = JSON.parse(secondBackup)
  changedRoute.payload.runs.find(run => run.admission.runId === continued.runId).admission.model = 'other-model'
  await assert.rejects(server.rpc('restoreBackup', { archive: encodeBackup(changedRoute) }), /invalid Run history/)
  const wrongPoint = JSON.parse(secondBackup)
  wrongPoint.payload.runs.find(run => run.admission.runId === continued.runId).previousCheckpoint.receipt = randomUUID()
  await assert.rejects(server.rpc('restoreBackup', { archive: encodeBackup(wrongPoint) }), /inconsistent Run checkpoint/)
  const counts = await server.rpc('restoreBackup', { archive: secondBackup })
  assert.equal(counts.canceledQueuedRuns, 0)
  assert.equal(counts.missingSessions, 3)
  const canceledHistory = await server.rpc('detail', { projectId, taskId: pending.taskId })
  assert.deepEqual(canceledHistory.runs, [canceled])
  const twiceRestored = await server.rpc('detail', id)
  assert.deepEqual(twiceRestored.runs, [{ ...prior, sessionNotIncluded: true }, { ...completed, sessionNotIncluded: true }])
  assert.equal(completed.previousRun, prior.runId)
  const acceptedHistory = await server.rpc('detail', { projectId, taskId: reviewed.id })
  assert.deepEqual(acceptedHistory.reviews, reviewBefore.reviews)
  assert.deepEqual(acceptedHistory.deliveries, reviewBefore.deliveries)
  assert.deepEqual(acceptedHistory.task, reviewBefore.task)
  await assert.rejects(stat(session), { code: 'ENOENT' })
  const legacy = JSON.parse(secondBackup)
  const olderDelivery = legacy.payload.deliveries[0]
  delete olderDelivery.modelReviewStatus
  delete olderDelivery.code.gitDiffObservation
  const olderRun = legacy.payload.runs.find(run => run.admission.runId === completed.runId)
  delete olderRun.exitEvidence
  delete olderRun.admission.model
  delete olderRun.admission.authorization
  delete olderRun.previousCheckpoint
  const canceledRecord = legacy.payload.runs.find(run => run.admission.runId === canceled.runId)
  canceledRecord.sessionNotIncluded = true
  await server.stop()
  server = await boot(true, join(root, 'legacy-restored-home'))
  await server.rpc('restoreBackup', { archive: encodeBackup(legacy) })
  const olderEvidence = await server.rpc('deliveryDetail', { projectId: olderDelivery.projectId,
    taskId: olderDelivery.taskId, deliveryId: olderDelivery.id })
  assert.equal(olderEvidence.modelReviewStatus, null)
  const olderPackage = JSON.parse(await server.rpc('exportReviewPackage', { projectId: olderDelivery.projectId,
    taskId: olderDelivery.taskId, deliveryId: olderDelivery.id }))
  assert.equal(olderPackage.projectChecks[0].exitCode, null)
  assert.deepEqual(olderEvidence.validationResults, [{ check: 'git-diff-check', snapshot: olderDelivery.snapshot,
    status: olderDelivery.code.gitDiffCheck, exitCode: null, observedAt: null, reason: null }])
  assert.deepEqual((await server.rpc('detail', { projectId, taskId: pending.taskId })).runs, [canceled])
  const historical = await server.rpc('detail', id)
  const olderSpec = await server.rpc('runTaskSpec', { ...id, runId: completed.runId })
  assert.deepEqual([olderSpec.authorization, olderSpec.route, olderSpec.previousCheckpoint], [null, null, null])
  assert.equal(historical.runs.find(run => run.runId === completed.runId).previousCheckpoint, undefined)
  assert.equal(Object.hasOwn(historical.runs.find(run => run.runId === completed.runId), 'exitSource'), false)
  const legacyHandoff = JSON.parse(await server.rpc('exportHandoff', { projectId: id.projectId }))
  assert.equal(Object.hasOwn(legacyHandoff.runs.find(run => run.runId === completed.runId), 'exitSource'), false)
  assert.equal(historical.runs.find(run => run.runId === completed.runId).authorization, undefined)
  assert.equal(historical.runs.find(run => run.runId === completed.runId).route, undefined)
  assert.ok(historical.runs.find(run => run.runId === prior.runId).route?.model)
  const corrected = JSON.parse(await server.rpc('exportBackup', {}))
  assert.equal(corrected.payload.runs.find(run => run.admission.runId === canceled.runId).sessionNotIncluded, undefined)
  assert.equal(modelRequests.length, requestsBeforeRestore + 1)
  await startFreshAfterRestore(server.url, server.cookie, completed, async () => {
    const unchanged = await server.rpc('detail', id)
    assert.deepEqual(unchanged.runs, historical.runs)
    assert.equal(modelRequests.length, requestsBeforeRestore + 1)
  })
  const fresh = await pollRun(server.rpc, id.projectId, id.taskId, run => run.previousRun === completed.runId && run.state === 'finished')
  assert.ok(fresh.receipt && fresh.receipt !== completed.receipt)
  assert.notEqual(fresh.sessionId, completed.sessionId)
  const freshInput = await server.rpc('runInput', { ...id, runId: fresh.runId })
  const previousCheckpoint = { runId: completed.runId, sessionId: completed.sessionId, revision: completed.revision,
    receipt: completed.receipt, lastEvent: completed.lastEvent, delivery: null }
  assert.deepEqual(fresh.previousCheckpoint, previousCheckpoint)
  assert.equal(fresh.authorization.routeSelection, 'operator-confirmed')
  assert.equal(fresh.authorization.scope, 'queue-once')
  assert.equal(fresh.authorization.executor, 'dsh-sdk')
  assert.ok(Number.isFinite(Date.parse(fresh.authorization.authorizedAt)))
  const handoffAfterRetry = JSON.parse(await server.rpc('exportHandoff', { projectId: id.projectId }))
  const entry = handoffAfterRetry.runs.find(run => run.runId === fresh.runId)
  assert.equal(entry.sessionId, fresh.sessionId)
  assert.deepEqual(entry.previousCheckpoint, previousCheckpoint)
  assert.deepEqual(entry.authorization, fresh.authorization)
  assert.deepEqual(freshInput.materials, [{ reference: 'restart.txt', text: 'Only for the new Session' }])
  assert.match(modelRequests.at(-1), /Only for the new Session/)
  assert.doesNotMatch(modelRequests.at(-1), /Only in the recovered Session/)
  assert.equal(modelRequests.length, requestsBeforeRestore + 2)
  await assert.rejects(stat(session), { code: 'ENOENT' })
  const finalHistory = await server.rpc('detail', id)
  assert.deepEqual(finalHistory.runs.slice(0, -1), historical.runs)
  await server.stop()
  await writeExecutionPatch(undefined)
  const savedBoard = join(root, 'second-restored-home')
  server = await boot(true, savedBoard)
  await rename(savedSession, session)
  const retryPlan = await server.rpc('planTask', { request: { ...id, commandId: randomUUID(), expectedVersion: twiceRestored.task.version } })
  const authorized = await server.rpc('startRun', { request: { ...request, commandId: randomUUID(), expectedVersion: retryPlan.version,
    previousRun: completed.runId, confirmation: await server.rpc('inspectPriorWorkspace', { ...id, priorRun: completed.runId }) } })
  await server.stop()
  await rename(session, savedSession)
  await rename(join(root, 'earlier-session'), session)
  await writeExecutionPatch(`http://127.0.0.1:${model.address().port}`)
  server = await boot(true, savedBoard)
  const refused = await pollRun(server.rpc, id.projectId, id.taskId, run => run.runId === authorized.runId && run.state === 'failed')
  assert.equal(refused.inputAttemptedAt, null)
  assert.equal(refused.receipt, null)
  assert.equal(modelRequests.length, requestsBeforeRestore + 2)
  return { archiveDownloaded: true, archiveUploaded: true, corruptIncompatibleAndConflictsRejected: true,
    reviewHistoryPreserved: true, missingSessionReported: true, queuedRunNotStarted: true,
    incompatibleSessionKept: true, compatibleSessionContinued: true,
    receiptsMatchedSession: true, secondRestorePreservedHistory: true, explicitFreshSession: true,
    queuedRestoreRechecked: true, staleSessionRejected: true, wrongInputRejected: true }
}

async function measureBoard(projectId) {
  const { measureTaskboardPage } = await import('./taskboard-browser.mjs')
  const phases = [0, 160, 320, 540, 780, 1_020, 40, 240, 480, 700, 930, 1_100]
  const changes = []
  for (let index = 0; index < 2_000; index++) {
    const taskId = randomUUID()
    const title = `Taskboard benchmark ${String(index).padStart(4, '0')}`
    const kind = ['report', 'documentation', 'feature', 'fix'][index % 4]
    const requirements = { title, description: `Update the ${kind} for module ${index % 17} and verify its migration path.`,
      acceptance: ['Run the package checks', 'Confirm the original data remains readable'],
      priority: ['normal', 'high', 'low'][index % 3], labels: [kind, `module-${index % 17}`],
    }
    await server.rpc('createTask', { request: { projectId, taskId, commandId: randomUUID(), expectedVersion: 0, requirements } })
    if (index < phases.length) {
      changes.push({ title, delay: phases[index], commit: () => server.rpc('planTask', {
        request: { projectId, taskId, commandId: randomUUID(), expectedVersion: 1 },
      }) })
    }
  }
  return measureTaskboardPage(server.url, server.cookie, changes)
}

async function verifySdkPatchChange(projectId, confirmation) {
  const start = await createStartRequest(server.rpc, projectId, confirmation, 'Keep the confirmed SDK deployment')
  const target = { projectId, taskId: start.taskId }
  const queued = await server.rpc('startRun', { request: start })
  await server.stop()
  server = undefined
  const sdkFile = join(root, 'openai-sdk.yml')
  const oldSdk = await readFile(sdkFile, 'utf8')
  await writeFile(sdkFile, oldSdk.replace('/v1', '/replacement/v1'))
  const offline = await readFile(executionPatch, 'utf8')
  await writeFile(executionPatch, offline.replace('dispatch: false', 'dispatch: true'))
  server = await boot(true, undefined, { OPENAI_API_KEY: openaiFixtureCredential })
  const first = await pollRun(server.rpc, projectId, start.taskId, run => run.runId === queued.runId && ['finished', 'failed'].includes(run.state))
  assert.equal(first.state, 'failed')
  assert.equal(first.inputAttemptedAt, null)
  assert.equal(first.receipt, null)
  assert.equal(modelRequests.length, 0)
  assert.deepEqual(await server.rpc('startRun', { request: start }), queued)
  const retry = await server.rpc('detail', target)
  const planned = await server.rpc('planTask', { request: { ...target, commandId: randomUUID(), expectedVersion: retry.task.version } })
  const fresh = await server.rpc('startRun', { request: { ...start, commandId: randomUUID(), expectedVersion: planned.version, previousRun: first.runId } })
  const completed = await pollRun(server.rpc, projectId, start.taskId, run => run.runId === fresh.runId && run.state === 'finished')
  assert.ok(completed.receipt)
  assert.deepEqual(openaiRequests, [{ path: '/replacement/v1/responses', model: 'gpt-5.4-mini', fixtureCredential: true }])
  await writeFile(sdkFile, oldSdk)
  const current = await server.rpc('detail', target)
  const resumePlan = await server.rpc('planTask', { request: { ...target, commandId: randomUUID(), expectedVersion: current.task.version } })
  await assert.rejects(server.rpc('startRun', { request: { ...start, mode: 'resume', commandId: randomUUID(),
    expectedVersion: resumePlan.version, previousRun: completed.runId } }), /SDK patch contents changed/)
  assert.equal((await server.rpc('detail', target)).runs.length, 2)
  assert.equal(modelRequests.length, 1)
  const archive = await server.rpc('exportBackup', {})
  assert.doesNotMatch(archive, /taskboard-fixture-key|replacement\/v1/)
  const legacy = JSON.parse(archive)
  const digests = legacy.payload.runs.map(run => run.admission.sdkPatchDigest)
  assert.equal(new Set(digests).size, 2)
  for (const digest of digests) assert.match(digest, /^[a-f0-9]{64}$/)
  for (const run of legacy.payload.runs) delete run.admission.sdkPatchDigest
  await server.stop()
  server = undefined
  server = await boot(true, join(root, 'legacy-overlay-home'), { OPENAI_API_KEY: openaiFixtureCredential })
  await server.rpc('restoreBackup', { archive: encodeBackup(legacy) })
  const restored = await server.rpc('detail', target)
  assert.deepEqual(restored.runs.map(run => [run.runId, run.state, run.receipt]),
    [first, completed].map(run => [run.runId, run.state, run.receipt]))
  assert.equal(modelRequests.length, 1)
  return { oldRunReceivedInput: false, oldReceiptReplayed: true, explicitlyRetriedRoute: true, changedPatchResumeRejected: true,
    legacyHistoryRestored: true }
}

async function verifyFailedRetry(rpc, projectId, confirmation) {
  const request = await createStartRequest(rpc, projectId, confirmation, 'Keep the failed Session and retry explicitly')
  const { taskId } = request
  const target = { projectId, taskId }
  const first = await rpc('startRun', { request })
  if (failedRecovery) {
    const recordedSession = await waitForFaultMarker(AbortSignal.timeout(25_000))
    const live = await pollRun(rpc, projectId, taskId, run => run.state === 'running' && run.receipt)
    assert.equal(live.sessionId, recordedSession)
    assert.equal(Object.hasOwn(live, 'sdkFailure'), false)
    await server.crash()
    server = await boot(true)
    rpc = server.rpc
  }
  const failed = await pollRun(rpc, projectId, taskId, run => run.runId === first.runId && run.state === 'failed')
  assert.ok(failed.receipt)
  assert.equal(failed.endReason, 'SDK turn failed')
  assert.equal(failed.sdkFailure.code, openaiDeployment ? 'AUTH' : 'INVALID_REQUEST')
  if (!openaiDeployment) assert.equal(failed.sdkFailure.status, 400)
  if (failedRecovery) assert.equal(failed.exitSource, 'persisted SDK launchd resource coalition')
  const archive = await rpc('exportBackup', {})
  const archived = JSON.parse(archive).payload.runs.find(run => run.admission.runId === first.runId)
  assert.deepEqual(archived.sdkFailure, failed.sdkFailure)
  assert.doesNotMatch(archive, /Deliberate fixture rejection|Fixture credential rejected/)
  const handoff = JSON.parse(await rpc('exportHandoff', { projectId }))
  assert.deepEqual(handoff.runs.find(run => run.runId === first.runId).sdkFailure, failed.sdkFailure)
  const { task } = await rpc('detail', target)
  assert.equal(task.status, 'blocked')
  const plan = await rpc('planTask', { request: { ...target, commandId: randomUUID(), expectedVersion: task.version } })
  const retry = await rpc('startRun', { request: { ...request, commandId: randomUUID(), previousRun: first.runId, expectedVersion: plan.version } })
  const completed = await pollRun(rpc, projectId, taskId, run => run.runId === retry.runId && run.state === 'finished')
  assert.equal(completed.previousRun, first.runId)
  assert.equal(Object.hasOwn(completed, 'sdkFailure'), false)
  assert.equal(completed.priorSessionId, failed.sessionId)
  assert.notEqual(completed.sessionId, failed.sessionId)
  assert.equal(modelRequests.length, 2)
  const history = await rpc('detail', target)
  assert.deepEqual(history.runs[0], failed)
  if (failedRetryProbe) {
    const snapshot = await rpc('exportBackup', {})
    await server.stop()
    server = await boot(true, join(root, 'failed-retry-restore'))
    const restored = source => server.rpc('restoreBackup', { archive: source })
    const copy = JSON.parse(snapshot)
    const saved = copy.payload.runs.find(run => run.admission.runId === failed.runId)
    const success = copy.payload.runs.find(run => run.admission.runId === completed.runId)
    success.sdkFailure = saved.sdkFailure
    await assert.rejects(restored(encodeBackup(copy)), /SDK failure requires a claimed Run with a failed turn/)
    delete success.sdkFailure
    saved.sdkFailure.status = 700
    await assert.rejects(restored(encodeBackup(copy)), /599/)
    assert.deepEqual(await server.rpc('listProjects', {}), [])
    await restored(snapshot)
    assert.deepEqual((await server.rpc('detail', target)).runs[0].sdkFailure, failed.sdkFailure)
    await server.stop()
    server = await boot(true, join(root, 'failed-retry-legacy'))
    delete saved.sdkFailure
    await restored(encodeBackup(copy))
    const legacy = (await server.rpc('detail', target)).runs[0]
    assert.equal(legacy.state, 'failed')
    assert.equal(Object.hasOwn(legacy, 'sdkFailure'), false)
    assert.equal(modelRequests.length, 2)
  }
  return { failedInputRetained: true, freshRetryLinked: true, modelRequests: 2, ...(failedRecovery && { recoveredFailure: failed.sdkFailure }) }
}

async function verifyTeam(projectId) {
  const { issueTeamMembership, visitTeamBoard, editSharedRequirements } = await import('./taskboard-browser.mjs')
  const key = await issueTeamMembership(server.url, server.cookie)
  const id = key.split('.')[0]
  const member = async (credential, project, input, headers = {}) => {
    const url = new URL('/taskboard-team-api', server.url)
    if (project) url.searchParams.set('project', project)
    return fetch(url, { method: input ? 'POST' : 'GET',
      headers: { ...(credential && { authorization: 'Bearer ' + credential }), 'content-type': 'application/json', ...headers },
      ...(input && { body: JSON.stringify(input) }) })
  }
  const status = async (call, code) => {
    const response = await call
    assert.equal(response.status, code)
    await response.body?.cancel()
  }
  const other = randomUUID()
  await server.rpc('createProject', { request: { commandId: randomUUID(), expectedVersion: 0,
    project: { id: other, title: 'Restricted project', root: projectRoot } } })
  const start = await createStartRequest(server.rpc, projectId, null, 'Check member access')
  const outside = await createStartRequest(server.rpc, other, null, 'Confidential')
  const comment = { projectId, taskId: start.taskId, expectedVersion: 2, commandId: randomUUID(), action: 'commented', text: 'Signed comment' }
  const detail = () => server.rpc('detail', { projectId, taskId: start.taskId })
  const change = async (request) => {
    const account = (await server.rpc('projectMembers', { projectId })).find(row => row.id === id)
    await server.rpc('changeMember', { request: { id, expectedVersion: account.version, ...request } })
  }
  await status(member(null, projectId), 401)
  await status(member(null, projectId, undefined, { cookie: server.cookie }), 401)
  await status(member(key, projectId, undefined, { origin: 'https://different.invalid' }), 403)
  await status(member(key, other), 403)
  await status(member(key, 'invalid'), 400)
  await status(member(key, projectId, comment, { 'content-type': 'text/plain' }), 415)
  await status(member(key, projectId, { ...comment, text: 'a'.repeat(262144) }), 413)
  await status(fetch(new URL('/taskboard-team-api', server.url), { method: 'DELETE' }), 405)
  const available = await (await member(key)).json()
  assert.deepEqual(available.projects, [{ id: projectId, title: 'SDK review', role: 'viewer' }])
  assert.equal(JSON.stringify(available).includes('Restricted project'), false)
  await visitTeamBoard(server.url, key, projectId, false)
  await status(member(key, projectId, comment), 403)
  await change({ action: 'grant', projectId, role: 'editor' })
  await visitTeamBoard(server.url, key, projectId, true)
  const edited = await detail()
  assert.equal(edited.task.description, 'Team edit accepted')
  assert.equal(edited.task.riskLevel, 'medium')
  assert.equal(edited.task.constraints, 'Preserve the build scripts')
  assert.equal(edited.task.revision, 2)
  assert.ok(edited.activity.slice(-2).every(entry => entry.member.id === id && entry.member.name === 'Lin'))
  const secondId = randomUUID()
  const secondSecret = randomBytes(32).toString('hex')
  await server.rpc('createMember', { request: { id: secondId, name: 'Kai', projectId, role: 'editor',
    verifier: createHash('sha256').update(secondSecret).digest('hex') } })
  await editSharedRequirements(server.url, [key, secondId + '.' + secondSecret], projectId)
  const shared = await detail()
  assert.deepEqual(shared.activity.slice(-2).map(entry => [entry.actor, entry.member.id]), [['member', id], ['member', secondId]])
  assert.equal(shared.task.revision, edited.task.revision + 2)
  assert.deepEqual(shared.task.workflow, { template: 'task.quick.v1' })
  assert.deepEqual(shared.revisions.at(-2).workflow, { template: 'task.milestone.v1', steps: ['Read the goal', 'Check the result'] })
  assert.equal(shared.task.description, 'Both editors reviewed the goal')
  for (const workflow of [{ template: 'task.quick.v1', steps: ['Unexpected'] }, { template: 'task.standard.v2', steps: [] }, { template: 'task.milestone.v1', steps: [] }]) {
    const { title, description, acceptance, priority, labels } = shared.task
    await status(member(key, projectId, { projectId, taskId: start.taskId, expectedVersion: shared.task.version,
      commandId: randomUUID(), action: 'edited', requirements: { title, description, acceptance, priority, labels, workflow } }), 400)
  }
  const edit = { ...comment, expectedVersion: shared.task.version }
  await status(member(key, projectId, { ...edit, taskId: outside.taskId }), 409)
  await status(member(key, other, { ...edit, projectId: other, taskId: outside.taskId }), 403)
  await status(member(key, projectId, { ...edit, member: { id, name: 'Owner' } }), 400)
  await status(member(key, projectId, { ...edit, action: 'accepted' }), 400)
  const methods = ['startRun', 'answerRunInteraction', 'reviewDelivery', 'exportBackup', 'changeMember', 'projectMembers',
    'executionRoute', 'setProjectMemory', 'previewRunInput', 'readDeliveryArtifact', 'inspectRunInputEvidence']
  for (const name of methods) {
    const method = 'taskboard/' + name
    await status(fetch(new URL('/api/' + method, server.url), { method: 'POST', headers: {
      authorization: 'Bearer ' + key, 'content-type': 'application/json',
    }, body: JSON.stringify({ type: 'client-request', rpcId: randomUUID(), method, payload: { args: {} } }) }), 401)
  }
  await status(member(key, projectId, edit), 200)
  await status(member(key, projectId, edit), 200)
  assert.equal((await detail()).activity.filter(entry => entry.commandId === edit.commandId).length, 1)
  await change({ action: 'grant', projectId, role: 'viewer' })
  await status(member(key, projectId, edit), 403)
  await change({ action: 'grant', projectId, role: null })
  await status(member(key, projectId), 403)
  await change({ action: 'grant', projectId: other, role: 'viewer' })
  const replacement = randomBytes(32).toString('hex')
  const verifier = createHash('sha256').update(replacement).digest('hex')
  await change({ action: 'rotate', verifier })
  await status(member(key, other), 401)
  const rotated = id + '.' + replacement
  await status(member(rotated, other), 200)
  const backup = await server.rpc('exportBackup', {})
  for (const excluded of [key, replacement, verifier, '"accounts"', '"verifier"']) assert.equal(backup.includes(excluded), false)
  await server.stop()
  server = await boot(true)
  await status(member(rotated, other), 200)
  await status(member(rotated, projectId), 403)
  await change({ action: 'disable' })
  await status(member(rotated, other), 401)
  assert.equal((await detail()).runs.length, 0)
  await server.stop()
  server = await boot(true, join(root, 'team-restored'))
  await server.rpc('restoreBackup', { archive: backup })
  assert.deepEqual(await server.rpc('projectMembers', { projectId }), [])
  await status(member(rotated, other), 401)
  await status(member(secondId + '.' + secondSecret, projectId), 401)
  const restored = await detail()
  assert.equal(restored.task.description, shared.task.description)
  assert.deepEqual(restored.activity.filter(entry => entry.action === 'edited').map(entry => entry.member.name), ['Lin', 'Lin', 'Kai'])
  if (process.argv.includes('--team-export')) {
    const path = process.argv[process.argv.indexOf('--team-export') + 1]
    assert.ok(path && !path.startsWith('--'), 'provide a new output path for the team backup')
    await writeFile(path, backup + '\n', { flag: 'wx', mode: 0o600 })
  }
  return { browserRoles: ['operator', 'viewer', 'editor'], deniedOperatorMethods: methods.length, scopedProjects: 2,
    concurrentEditors: 2, staleEditRejected: true, restoredAccounts: 0, attributedEdits: 4, replayedComments: 0, rotatedAndRevoked: true, restarted: true, backupExcludedCredentials: true }
}

/** Verify the source fixture's portable backup in this receiver's independently initialized Host. */
async function receiveTeamFixture(path) {
  const archive = await readFile(path, 'utf8')
  const checksum = createHash('sha256').update(archive).digest('hex')
  await server.rpc('restoreBackup', { archive })
  const projects = await server.rpc('listProjects', {})
  assert.equal(projects.length, 2)
  const { id: projectId } = projects.find(project => project.title === 'SDK review')
  for (const { id } of projects) assert.deepEqual(await server.rpc('projectMembers', { projectId: id }), [])
  const [task] = await server.rpc('listTasks', { projectId, includeArchived: true })
  assert.equal(task.description, 'Both editors reviewed the goal')
  const detail = await server.rpc('detail', { projectId, taskId: task.id })
  const edits = detail.activity.filter(activity => activity.actor === 'member' && activity.action === 'edited')
  assert.deepEqual(edits.map(edit => edit.member.name), ['Lin', 'Lin', 'Kai'])
  assert.equal(new Set(edits.map(edit => edit.member.id)).size, 2)
  assert.equal(detail.runs.length, 0)
  const id = randomUUID()
  const secret = randomBytes(32).toString('hex')
  await server.rpc('createMember', { request: { id, name: 'Receiver', projectId, role: 'viewer',
    verifier: createHash('sha256').update(secret).digest('hex') } })
  const url = new URL('/taskboard-team-api', server.url)
  url.searchParams.set('project', projectId)
  const headers = { authorization: 'Bearer ' + id + '.' + secret, 'content-type': 'application/json' }
  const response = await fetch(url, { headers })
  assert.equal(response.status, 200)
  const board = await response.json()
  assert.deepEqual(board.projects, [{ id: projectId, title: 'SDK review', role: 'viewer' }])
  assert.equal(board.tasks[0].task.description, task.description)
  const refused = await fetch(url, { method: 'POST', headers, body: JSON.stringify({
    action: 'commented', projectId, taskId: task.id, expectedVersion: task.version, commandId: randomUUID(), text: 'Read-only probe',
  }) })
  assert.equal(refused.status, 403)
  await refused.body?.cancel()
  return { archiveSha256: checksum, projects: projects.length, historicalEditors: 2, restoredAccounts: 0,
    receiverViewerRead: true, receiverViewerWriteDenied: true, startedRuns: detail.runs.length, platform: process.platform, arch: process.arch }
}

async function verifyDeployment(projectId) {
  assert.equal(new URL(server.url).hostname, '127.0.0.1')
  assert.deepEqual(await server.rpc('executionRoute', { projectId }), {
    state: 'configured', provider: 'deepseek-official', model: 'deepseek-v4-pro',
  })
  const method = 'taskboard/exportBackup'
  const response = await fetch(new URL('/api/' + method, server.url), {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'client-request', rpcId: randomUUID(), method, payload: { args: {} } }),
  })
  assert.ok([401, 403].includes(response.status))
  await response.body?.cancel()
  assert.doesNotMatch(await server.rpc('exportBackup', {}), /deployment-fixture|DEEPSEEK_API_KEY/)
  return { documentedPatchLoaded: true, localOnly: true, backupRequiresAuthentication: true, credentialsExcluded: true }
}

let publishedCommit
if (prDelivery) {
  const git = (...args) => promisify(execFile)('git', args)
  await git('clone', '--quiet', '--no-hardlinks', '--', prInput, projectRoot)
  publishedCommit = (await git('-C', projectRoot, 'rev-parse', 'HEAD')).stdout.trim()
  const base = (await git('-C', projectRoot, 'merge-base', 'HEAD', 'origin/codely_bridge')).stdout.trim()
  assert.notEqual(base, publishedCommit)
  await git('-C', projectRoot, 'switch', '-c', 'delivery-capture', base)
} else if (!addReceipt) await mkdir(projectRoot)
let server
const modelRequests = []

function interactionTool(index) {
  if (index === 1) return { name: 'ask_user_question', input: { questions: [{
    id: 'color', header: 'Color', question: 'Choose a color', options: [{ label: 'Blue' }, { label: 'Green' }],
  }] } }
  const action = ['allowed', 'rejected', 'cancelled'][index - 2]
  if (action) return { name: 'write', input: { file_path: join(projectRoot, `approval-${action}.txt`), content: 'one scoped write' } }
}

function taskToolResult(body, index = 1) {
  const blocks = JSON.parse(body).messages.flatMap(message => Array.isArray(message.content) ? message.content : [])
  const result = blocks.find(block => block.type === 'tool_result' && block.tool_use_id === `taskboard-${index}`)
  const value = typeof result.content === 'string' ? result.content : result.content[0].text
  return JSON.parse(value)
}

function scopedTaskTool(index, body) {
  if (index === 1) return { name: 'taskboard_read', input: {} }
  if (index > 4) return
  const { version, description, constraints, riskLevel } = taskToolResult(body)
  assert.equal(riskLevel, 'medium')
  assert.equal(constraints, 'Only inspect source files')
  assert.equal(description, 'Read and post progress to the current task')
  const input = { kind: 'progress', text: 'Source inspection finished', expected_version: index === 3 ? version - 1 : version }
  if (index === 2) input.task_id = randomUUID()
  return { name: 'taskboard_update', input }
}

function deliveryTool(index, body) {
  if (index === 1 || index === 8) return { name: 'taskboard_read', input: {} }
  if (index === 2) return { name: 'read', input: { file_path: join(projectRoot, 'notes.txt') } }
  if (index === 3) return { name: 'write', input: { file_path: join(projectRoot, 'notes.txt'), content: reviewedNotes } }
  if (index !== 4 && index !== 5 && index !== 9) return
  const { version, acceptance } = taskToolResult(body, index === 9 ? 8 : 1)
  return { name: 'taskboard_submit_delivery', input: {
    expected_version: version, summary: 'Updated the notes', changes: ['notes.txt'], unfinished: [], knownIssues: [], files: [],
    verification: index === 4 ? [] : [{ criterion: acceptance[0], status: 'not-run', evidence: 'Fixture has no automated check' }],
  } }
}

function milestoneTool(index, body) {
  if (index % 3 === 1) return { name: 'taskboard_read', input: {} }
  if (index % 3 !== 2) return
  const { version, milestone, workflow, acceptance } = taskToolResult(body, index - 1)
  const stage = index === 8 ? 2 : 1
  assert.equal(workflow.template, 'task.milestone.v1')
  assert.equal(milestone, stage)
  assert.deepEqual(acceptance, stage === 2 ? ['Publish notes', 'Synchronize the details'] : ['Prepare notes'])
  return { name: 'taskboard_submit_delivery', input: { expected_version: version, summary: 'Stage submission ' + index,
    changes: [], unfinished: [], knownIssues: [], files: [],
    verification: acceptance.map(criterion => ({ criterion, status: 'passed', evidence: 'Checked the staged fixture' })) } }
}

function browserRunTool(index, body) {
  if (reviewedRepair && index === 7) {
    assert.ok(body.includes(repairFeedback))
    return { name: 'read', input: { file_path: join(projectRoot, 'notes.txt') } }
  }
  if (reviewedRepair && index === 8) return { name: 'write', input: { file_path: join(projectRoot, 'notes.txt'), content: 'corrected browser work\n' } }
  if (reviewedRepair && index === 9) return { name: 'taskboard_read', input: {} }
  if (reviewedRepair && index === 10) {
    const { version, acceptance } = taskToolResult(body, 9)
    return { name: 'taskboard_submit_delivery', input: {
      expected_version: version, summary: 'Corrected the notes', changes: ['notes.txt'], files: [], unfinished: [], knownIssues: [],
      verification: [{ criterion: acceptance[0], status: 'passed', evidence: 'Corrected the content and submitted the project build' }],
    } }
  }
  if (index === 1) return interactionTool(index)
  if (index === 2) return { name: 'read', input: { file_path: join(projectRoot, 'notes.txt') } }
  if (index === 3) return { name: 'write', input: { file_path: join(projectRoot, 'notes.txt'), content: 'reviewed browser work\n' } }
  if (index === 4) return { name: 'taskboard_read', input: {} }
  if (index === 5) {
    const { version, acceptance, workflow } = taskToolResult(body, 4)
    assert.deepEqual(workflow, noModelReview ? { template: 'task.quick.v1' } : { template: 'task.standard.v1', steps: ['Read notes', 'Review changes'] })
    return { name: 'taskboard_submit_delivery', input: {
      expected_version: version, summary: 'Updated the notes', changes: ['notes.txt'], unfinished: [], knownIssues: [], files: [],
      verification: [{ criterion: acceptance[0], status: noModelReview ? 'passed' : 'not-run',
        evidence: noModelReview ? 'Read and updated notes.txt' : 'Fixture has no automated check' }],
    } }
  }
}

async function verifyPendingReview(body) {
  const { deliveryId } = JSON.parse(body.input.find(item => item.role === 'user').content[0].text)
  const [project] = await server.rpc('listProjects', {})
  const [task] = await server.rpc('listTasks', { projectId: project.id, includeArchived: false })
  const ids = { projectId: project.id, taskId: task.id, deliveryId }
  const { modelReviews: [attempt] } = await server.rpc('deliveryDetail', ids)
  assert.equal(attempt.state, 'requested')
  pendingReviewArchive = await server.rpc('exportBackup', {})
  const { commandId, snapshot, provider, model, language } = attempt
  const request = { ...ids, commandId, snapshot, provider, model, language }
  assert.deepEqual(await server.rpc('requestModelReview', { request }), attempt)
  await assert.rejects(server.rpc('requestModelReview', { request: { ...request, commandId: randomUUID() } }), /already requested/)
}

const model = createServer(async (request, response) => {
  let body = ''
  for await (const chunk of request) body += chunk
  const isReviewer = coverageReviewProbe && request.url === '/v1/responses'
  const requestIndex = isReviewer ? reviewRequests.push(JSON.parse(body)) : modelRequests.push(body)
  if (windowsJobCrash && body.includes(successorGoal)) windowsMembersAtSuccessor = windowsMembers.filter(processAlive)
  if (openaiDeployment || isReviewer) {
    if (isReviewer) {
      if (requestIndex === 1) await verifyPendingReview(JSON.parse(body))
      assert.equal(request.headers.authorization, 'Bearer review-fixture-key')
      assert.equal(JSON.parse(body).model, 'gpt-5.4-mini')
      assert.equal(JSON.parse(body).tools?.length ?? 0, 0)
      assert.doesNotMatch(body, /notes\.txt|criteria\.txt|Synchronize the details|reviewed browser work|web-taskboard-/)
    }
    openaiRequests.push({ path: request.url, model: JSON.parse(body).model,
      fixtureCredential: request.headers.authorization === 'Bearer ' + openaiFixtureCredential })
    if (!sdkPatchChange && requestIndex === 1) {
      response.writeHead(401, { 'content-type': 'application/json' })
      response.end(JSON.stringify({ error: { message: 'Fixture credential rejected', type: 'invalid_request_error' } }))
      return
    }
    const text = isReviewer ? 'The project build exited with 17. Check the unverified criterion.' : 'Complete'
    const message = { type: 'message', id: 'msg_local', role: 'assistant', content: [{ type: 'output_text', text }] }
    const frames = [
      { type: 'response.created', response: { id: 'resp_local' } },
      { type: 'response.output_item.added', output_index: 0, item: { type: 'message', id: message.id, role: message.role } },
      { type: 'response.output_text.delta', output_index: 0, content_index: 0, delta: text },
      { type: 'response.output_item.done', output_index: 0, item: message },
      { type: 'response.completed', response: { id: 'resp_local', status: 'completed', output: [message],
        usage: { input_tokens: 3, output_tokens: 1, total_tokens: 4 } } },
    ]
    response.writeHead(200, { 'content-type': 'text/event-stream' })
    response.end(frames.map(frame => `event: ${frame.type}\ndata: ${JSON.stringify(frame)}\n\n`).join(''))
    return
  }
  if (parallel && requestIndex <= 2) {
    if (requestIndex === 2) bothModels.resolve()
    await dispatchRelease.promise
  }
  if ((failedRetryProbe && requestIndex === 1) || (liveTurnOwnership && requestIndex === 2)) {
    response.writeHead(400, { 'content-type': 'application/json' })
    response.end(JSON.stringify({ error: { type: 'invalid_request_error', message: 'Deliberate fixture rejection' } }))
    return
  }
  if (resumeCompacted && requestIndex === 2) {
    response.writeHead(400, { 'content-type': 'application/json' })
    response.end(JSON.stringify({ error: { type: 'invalid_request_error', message: 'Input exceeds the model context window' } }))
    return
  }
  if (dispatch) await dispatchRelease.promise
  const quoteShell = value => "'" + value.replaceAll("'", "'\\''") + "'"
  let prTool
  if (prDelivery && requestIndex === 1) {
    await promisify(execFile)('git', ['-C', projectRoot, 'merge', '--ff-only', publishedCommit])
    await promisify(execFile)(process.execPath, ['--test', 'scripts/taskboard/delivery-ci.test.mjs'], { cwd: projectRoot })
    prTool = { name: 'taskboard_read', input: {} }
  } else if (prDelivery && requestIndex === 2) {
    const { version, acceptance } = taskToolResult(body)
    prTool = { name: 'taskboard_submit_delivery', input: { expected_version: version, summary: 'Verify delivery commit and CI linkage',
      changes: ['GitHub Actions workflow, read-only receipt verifier and behavior tests'], files: [], unfinished: [],
      knownIssues: ['Hosted CI and human review are tracked independently'],
      verification: [{ criterion: acceptance[0], status: 'passed', evidence: 'node --test scripts/taskboard/delivery-ci.test.mjs passed on the delivered checkout' }] } }
  }
  const requestScopeTool = hostCrash || windowsJobCrash ? JSON.stringify(JSON.parse(body).messages.at(-1)).includes(crashTaskGoal)
    : macosScope && requestIndex === 1
  let validationTool
  if (scriptScope && requestIndex === 1) validationTool = { name: 'taskboard_read', input: {} }
  if (scriptScope && requestIndex === 2) {
    const { version, acceptance } = taskToolResult(body)
    validationTool = { name: 'taskboard_submit_delivery', input: { expected_version: version, summary: 'Ready to validate',
      files: [], changes: [], unfinished: [], knownIssues: [],
      verification: [{ criterion: acceptance[0], status: 'passed', evidence: 'Reviewed the fixture' }] } }
  }
  const tool = milestoneProbe ? milestoneTool(requestIndex, body) : scriptScope ? validationTool : prDelivery ? prTool : parallel ? parallelTool(body) : browserRunProbe ? browserRunTool(modelRequests.length, body)
    : interactionProbe ? interactionTool(modelRequests.length) : taskToolsProbe ? scopedTaskTool(modelRequests.length, body)
    : deliveryProbe ? deliveryTool(modelRequests.length, body) : requestScopeTool ? {
    name: windowsJobCrash ? 'pwsh' : 'bash', input: {
      command: windowsJobCrash ? 'Add-Content -LiteralPath scope-writes.log -Value $PID; Set-Content -LiteralPath scope-tool.pid -Value $PID; Start-Sleep -Seconds 90'
        : [process.execPath, scopeToolPath].map(quoteShell).join(' '), description: 'Keep the fixture child alive',
    },
  } : undefined
  const inputTokens = usageReplay ? usageReplay.inputTokens + requestIndex - 1 : 1
  const frames = [
    { type: 'message_start', message: { id: 'dispatch-fixture', model: 'deepseek-v4-pro', usage: { input_tokens: inputTokens, output_tokens: 0 } } },
    { type: 'content_block_start', index: 0, content_block: tool
      ? { type: 'tool_use', id: `taskboard-${requestIndex}`, name: tool.name, input: {} }
      : { type: 'text', text: runContextProbe && requestIndex === 1 ? 'First result '.repeat(350)
        : runContextProbe && requestIndex === 2 ? 'Retain final historical finding'
          : resumeCompacted && requestIndex === 3 ? compactedContext : usageReplay?.text ?? 'Accepted' } },
    ...tool ? [{ type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(tool.input) } }] : [],
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: tool ? 'tool_use' : 'end_turn' }, usage: { output_tokens: usageReplay?.outputTokens ?? 1 } },
    { type: 'message_stop' },
  ]
  response.writeHead(200, { 'content-type': 'text/event-stream' })
  response.end(frames.map(frame => `event: ${frame.type}\ndata: ${JSON.stringify(frame)}\n\n`).join(''))
})
async function writeExecutionPatch(modelEndpoint, patches = [], testPlugin) {
  const overlay = [{
    id: 'taskboard-controller',
    config: { worktreeRoot: join(root, 'worktrees'), ...(taskBudgetProbe && { maxRepairRunsPerTask: 2 }), ...(parallel ? { maxParallelRuns: 2 } : {}), ...(forceTimeout ? { stopTimeoutMs: 1_200 } : {}), execution: {
      reference: 'fixture', sessionRoot: join(root, 'sessions'), provider: 'deepseek-official', model: 'deepseek-v4-pro',
      dispatch: modelEndpoint !== undefined,
      ...(native && { nativeExecutors: { [nativeExecutor]: native.overlay, ...(nextNative && { [nextExecutor]: nextNative.overlay }) } }),
      patches,
      ...(lostReceipt ? { requestTimeoutMs: 1_000 } : {}),
      ...(modelEndpoint ? { env: { DEEPSEEK_API_KEY: 'local-fixture', DEEPSEEK_BASE_URL: modelEndpoint, DSH_TELEMETRY_DISABLED: '1' } } : {}),
    } },
  }]
  if (coverageReviewProbe) {
    overlay[0].config.review = { provider: 'openai', model: 'gpt-5.4-mini', maxAttempts: 2, timeoutMs: 15000, maxOutputTokens: 256 }
    overlay.push({ id: 'llm-pi-ai', config: { providers: { openai: {
      apiKeyEnv: 'TASKBOARD_REVIEW_TEST_KEY', baseURL: `http://127.0.0.1:${model.address().port}/v1`,
    } } } })
  }
  if (runContextProbe) overlay.push({ id: 'llm-deepseek', config: { models: [
    { id: 'deepseek-v4-pro', contextWindow: 2048 }, { id: 'deepseek-v4-flash', contextWindow: 1024 },
  ] } })
  if (testPlugin) {
    const filename = testPlugin + '.mjs'
    await copyFile(new URL('./' + filename, import.meta.url), join(root, filename))
    overlay.push({ insert: [{
      id: testPlugin, name: './' + filename, config: { marker: faultMarker },
    }] })
  }
  await writeFile(executionPatch, JSON.stringify(overlay))
}

async function prependIndependentPromptPatch() {
  const filename = 'taskboard-prepend-sdk-prompt.mjs'
  await copyFile(new URL('./' + filename, import.meta.url), join(root, filename))
  const patch = join(root, 'prepend-sdk-prompt.yml')
  await writeFile(patch, JSON.stringify([{ insert: [{
    id: 'taskboard-prepend-sdk-prompt', name: './' + filename, config: { taskGoal: runTurnGoal, earlierGoal: earlierTurnGoal },
  }] }]))
  return patch
}

async function lossOfSdkReplyPatch() {
  const filename = 'taskboard-drop-sdk-ack.mjs'
  await copyFile(new URL('./' + filename, import.meta.url), join(root, filename))
  const patch = join(root, 'drop-sdk-ack.yml')
  await writeFile(patch, JSON.stringify([{ insert: [{
    id: 'taskboard-drop-sdk-ack', name: './' + filename, config: {
      marker: faultMarker, dropFailedTurn: failedRecovery,
      ...(windowsJobCrash && { pidFile: join(projectRoot, 'scope-sdk.pid'), keepReply: !windowsLostReceipt }),
    },
  }] }]))
  return patch
}

async function withholdSdkPromptPatch() {
  const filename = 'taskboard-withhold-prompt.mjs'
  await copyFile(new URL('./' + filename, import.meta.url), join(root, filename))
  const patch = join(root, 'withhold-sdk-prompt.yml')
  await writeFile(patch, JSON.stringify([{ insert: [{
    id: 'taskboard-withhold-prompt', name: './' + filename, config: { arm: join(root, 'withhold-prompt'), marker: faultMarker },
  }] }]))
  return patch
}

async function interactionPatch() {
  const filename = 'taskboard-interaction-approval.mjs'
  await copyFile(new URL('./' + filename, import.meta.url), join(root, filename))
  const patch = join(root, 'interactions.yml')
  await writeFile(patch, JSON.stringify([{ insert: [
    { id: 'taskboard-interaction-approval', name: './' + filename },
  ] }]))
  return patch
}

async function disconnectPatch() {
  const filename = 'taskboard-disconnect-sdk.mjs'
  await copyFile(new URL('./' + filename, import.meta.url), join(root, filename))
  const patch = join(root, 'disconnect-sdk.yml')
  await writeFile(patch, JSON.stringify([{ insert: [{ id: 'taskboard-disconnect-sdk', name: './' + filename }] }]))
  return patch
}

async function verifyReviewRequests(attempts, expectedSummary) {
  const { Context } = await import('@deepseek-ai/cordis')
  const { default: JsonlSessionPersistence } = await import('@deepseek-ai/dsh-session-persistence-jsonl')
  const ctx = new Context()
  try {
    await ctx.plugin(JsonlSessionPersistence, { root: join(root, 'home', 'sessions') })
    for (const [index, attempt] of attempts.entries()) {
      const reader = await ctx.sessionPersistence.open(attempt.sessionId, 'read')
      try {
        const { events } = await reader.read(0)
        assert.deepEqual(events.map(event => event.type), ['taskboard/review-request'])
        const { data } = events[0]
        if (index === 1) {
          const saved = structuredClone(data)
          const content = JSON.parse(saved.messages[0].content[0].text)
          saved.commandId = '{{command:1}}'
          saved.deliveryId = content.deliveryId = '{{delivery:1}}'
          saved.snapshot = content.snapshot = '{{snapshot:1}}'
          saved.messages[0].id = '{{message:1}}'
          saved.messages[0].content[0].text = JSON.stringify(content, null, 2)
          const header = { type: 'session', ...reader.header, id: '{{session:1}}', createdAt: 0 }
          const snapshot = [header, { type: events[0].type, data: saved }].map(item => JSON.stringify(item)).join('\n') + '\n'
          const fixture = new URL('../../../../snapshots/web/taskboard-coverage-review/session.v4.jsonl', import.meta.url)
          assert.equal(snapshot, await readFile(fixture, 'utf8'))
        }
        const body = reviewRequests[index]
        const input = body.input.find(item => item.role === 'user')
        assert.deepEqual(JSON.parse(input.content[0].text), JSON.parse(expectedSummary))
        assert.deepEqual(data.messages.map(message => message.content), [[{ type: 'text', text: input.content[0].text }]])
        assert.equal(body.instructions ?? body.input.find(item => item.role === 'developer')?.content, data.system)
        assert.deepEqual([data.commandId, data.deliveryId, data.snapshot, data.provider, data.model, data.intent, data.maxTokens],
          [attempt.commandId, attempt.deliveryId, attempt.snapshot, 'openai', body.model, 'review', body.max_output_tokens])
      } finally { await reader.close() }
    }
  } finally { await ctx.fiber.dispose() }
}

async function verifyRestoredScriptCheck() {
  const archive = await server.rpc('exportBackup', {})
  const document = JSON.parse(archive)
  const [delivery] = document.payload.deliveries
  const ids = { projectId: delivery.projectId, taskId: delivery.taskId, deliveryId: delivery.id }
  const before = await server.rpc('deliveryDetail', ids)
  if (coverageReviewProbe) {
    assert.deepEqual(before.modelReviews.map(attempt => attempt.state), ['failed', 'completed'])
    const attempt = before.modelReviews[1]
    const { commandId, snapshot, language, provider, model } = attempt
    const request = { ...ids, commandId, snapshot, language, provider, model }
    assert.deepEqual(await server.rpc('requestModelReview', { request }), attempt)
    await assert.rejects(server.rpc('requestModelReview', { request: { ...request, language: 'zh' } }), /identity reused/)
    await assert.rejects(server.rpc('requestModelReview', { request: { ...request, commandId: randomUUID(), model: 'unknown' } }), /route changed/)
    await assert.rejects(server.rpc('requestModelReview', { request: { ...request, commandId: randomUUID() } }), /limit reached/)
    assert.equal(reviewRequests.length, 2)
    const summary = await server.rpc('exportReviewPackage', ids)
    await verifyReviewRequests(before.modelReviews, summary)
  }
  const script = delivery.code.projectScriptCheck.script
  const differentScript = customScript ? { ...customScript, manager: customManager === 'pnpm' ? 'npm' : 'pnpm' } : script === 'build' ? 'test' : 'build'
  const command = await createStartRequest(server.rpc, ids.projectId, await server.rpc('inspectProject', { projectId: ids.projectId }), 'Verify script consent')
  await assert.rejects(server.rpc('startRun', { request: command }), /project script differs/)
  await assert.rejects(server.rpc('startRun', { request: { ...command, confirmedScript: differentScript } }), /project script differs/)
  assert.deepEqual((await server.rpc('detail', { projectId: ids.projectId, taskId: command.taskId })).runs, [])
  await server.stop()
  server = await boot(true, join(root, 'script-restored-home'))
  const restore = doc => server.rpc('restoreBackup', { archive: encodeBackup(doc) })
  if (coverageReviewProbe) {
    const altered = structuredClone(document)
    const attempts = altered.payload.tasks.find(entry => entry.task.id === ids.taskId).modelReviews
    attempts.push(attempts[0])
    await assert.rejects(restore(altered), /unbound model review/)
  }
  const changed = structuredClone(document)
  changed.payload.projects[0].project.projectScript = differentScript
  await assert.rejects(restore(changed), /inconsistent project script authorization/)
  const missing = structuredClone(document)
  delete missing.payload.deliveries[0].code.projectScriptCheck
  await assert.rejects(restore(missing), /inconsistent project script evidence/)
  assert.deepEqual(await server.rpc('listProjects', {}), [])
  await server.rpc('restoreBackup', { archive })
  assert.deepEqual(await server.rpc('deliveryDetail', ids), before)
  const { task, reviews } = await server.rpc('detail', { projectId: ids.projectId, taskId: ids.taskId })
  assert.equal(task.status, 'done')
  assert.equal(reviews.length, 1)
  assert.equal(reviews[0].verdict, 'accept')
}

async function verifyUnconfirmedReviewRecovery() {
  await server.stop()
  server = await boot(true, join(root, 'unconfirmed-review-home'))
  await server.rpc('restoreBackup', { archive: pendingReviewArchive })
  const [entry] = JSON.parse(pendingReviewArchive).payload.tasks
  const [saved] = entry.modelReviews
  const { projectId, taskId, deliveryId, commandId, snapshot, provider, model, language } = saved
  const ids = { projectId, taskId, deliveryId }
  const request = { ...ids, commandId, snapshot, provider, model, language }
  assert.equal((await server.rpc('deliveryDetail', ids)).modelReviewStatus, 'requested')
  assert.deepEqual(await server.rpc('requestModelReview', { request }), saved)
  assert.equal(reviewRequests.length, 2)
  await delay(Math.max(0, Date.parse(saved.expiresAt) - Date.now() + 1))
  const completed = await server.rpc('requestModelReview', { request: { ...request, commandId: randomUUID() } })
  assert.equal(completed.state, 'completed')
  const after = await server.rpc('deliveryDetail', ids)
  assert.deepEqual(after.modelReviews, [saved, completed])
  const task = await server.rpc('detail', { projectId, taskId })
  assert.equal(task.task.status, 'in_review')
  assert.equal(task.reviews.length, 0)
  assert.equal(reviewRequests.length, 3)
  if (reviewedRepair) {
    const identity = { projectId, taskId }
    const [original] = task.deliveries
    const decision = { ...ids, revision: original.revision, snapshot, expectedVersion: task.task.version, deliveryVersion: original.version,
      commandId: randomUUID(), verdict: 'return', waivers: [], feedback: repairFeedback }
    for (const assessmentId of [saved.commandId, randomUUID()]) {
      await assert.rejects(server.rpc('reviewDelivery', { request: { ...decision, assessmentId } }), /requires a completed assessment/)
    }
    const { verifyReviewedRepair } = await import('./taskboard-browser.mjs')
    await verifyReviewedRepair(server.url, server.cookie, repairFeedback, original, async () => {
      const returned = await server.rpc('detail', identity)
      assert.equal(returned.reviews[0].assessmentId, completed.commandId)
      assert.equal(returned.reviews[0].feedback, repairFeedback)
      assert.equal(returned.runs.length, 1)
      assert.equal(modelRequests.length, 6)
    })
    const accepted = await server.rpc('detail', identity)
    assert.deepEqual(accepted.reviews.map(item => item.verdict), ['return', 'accept'])
    assert.equal(accepted.deliveries.length, 2)
    assert.equal(accepted.runs[1].previousRun, accepted.runs[0].runId)
    const successor = { ...identity, runId: accepted.runs[1].runId }
    const reference = { id: original.id, version: original.version, snapshot: original.snapshot }
    const spec = await server.rpc('runTaskSpec', successor)
    assert.deepEqual(spec.previousCheckpoint.delivery, reference)
    const handoff = JSON.parse(await server.rpc('exportHandoff', { projectId }))
    assert.deepEqual(handoff.runs.find(run => run.runId === successor.runId).previousCheckpoint.delivery, reference)
    const input = await server.rpc('runInput', successor)
    assert.equal(input.reviewFeedback, repairFeedback)
    assert.equal(accepted.task.status, 'done')
    assert.equal(reviewRequests.length, 3)
    const archive = await server.rpc('exportBackup', {})
    await server.stop()
    server = await boot(true, join(root, 'repair-history'))
    const invalid = JSON.parse(archive)
    invalid.payload.reviews.find(item => item.verdict === 'return').assessmentId = saved.commandId
    await assert.rejects(server.rpc('restoreBackup', { archive: encodeBackup(invalid) }), /requires a completed assessment/)
    await server.rpc('restoreBackup', { archive })
    assert.deepEqual((await server.rpc('detail', identity)).reviews, accepted.reviews)
    assert.deepEqual((await server.rpc('runTaskSpec', successor)).previousCheckpoint, spec.previousCheckpoint)
    await server.stop()
    server = await boot(true, join(root, 'repair-checkpoint-negative'))
    const changed = JSON.parse(archive)
    const point = changed.payload.runs.find(run => run.admission.runId === successor.runId).previousCheckpoint
    for (const wrong of [null, { ...reference, id: accepted.deliveries[1].id }, { ...reference, version: reference.version + 1 },
      { ...reference, snapshot: '0'.repeat(64) }]) {
      point.delivery = wrong
      await assert.rejects(server.rpc('restoreBackup', { archive: encodeBackup(changed) }), /inconsistent checkpoint delivery/)
    }
    delete point.delivery
    await assert.rejects(server.rpc('restoreBackup', { archive: encodeBackup(changed) }), /inconsistent Run authorization/)
    assert.deepEqual(await server.rpc('listProjects', {}), [])
  }
}

async function restoreNativeHandoff(ids, detail, successorId) {
  const archive = await server.rpc('exportBackup', {})
  const invalid = JSON.parse(archive)
  const successor = invalid.payload.runs.find(run => run.admission.runId === successorId)
  successor.previousCheckpoint.sessionId = successor.admission.session.sessionId
  await server.stop()
  server = await boot(true, join(root, 'handoff-restored'))
  await assert.rejects(server.rpc('restoreBackup', { archive: encodeBackup(invalid) }), /inconsistent Run checkpoint/)
  assert.deepEqual(await server.rpc('listProjects', {}), [])
  assert.deepEqual(await server.rpc('restoreBackup', { archive }), {
    projects: 1, tasks: 1, missingSessions: 2, canceledQueuedRuns: 0,
  })
  assert.deepEqual(await server.rpc('detail', ids), {
    ...detail, runs: detail.runs.map(run => ({ ...run, sessionNotIncluded: true })),
  })
}

async function verifyInterruptedSwitch() {
  const { queueNativeRun, stopNativeRun, startStoppedNativeTask, inspectNativeResubmission } = await import('./taskboard-browser.mjs')
  const label = executor => executor === 'codex' ? 'Codex' : 'Codely'
  await queueNativeRun(server.url, server.cookie, await realpath(projectRoot), label(nativeExecutor))
  await native.waitForHeldRequest()
  const [project] = await server.rpc('listProjects', {})
  const projectId = project.id
  const [task] = await server.rpc('listTasks', { projectId, includeArchived: false })
  const ids = { projectId, taskId: task.id }
  const running = await pollRun(server.rpc, projectId, task.id, run => run.state === 'running' && run.receipt)
  native.confirmFileResult()
  assert.equal(await readFile(join(running.workspace, 'notes.txt'), 'utf8'), handoffLine + '\n')
  assert.equal(running.authorization.executor, nativeExecutor)
  await assert.rejects(server.rpc('exportBackup', {}), /wait for the active Run to exit/)
  const live = await server.rpc('detail', ids)
  const confirmation = await server.rpc('inspectProject', { projectId })
  await assert.rejects(server.rpc('startRun', { request: { ...ids, expectedVersion: live.task.version, commandId: randomUUID(),
    previousRun: running.runId, mode: 'fresh', nativeExecutor: nextExecutor, confirmation, confirmedRoute: running.route, materials: [] } }),
  /run requires a todo task/)
  assert.equal(nextNative.requests.length, 0)
  await stopNativeRun(server.url, server.cookie)
  const { payload: released } = JSON.parse(await server.rpc('exportBackup', {}))
  assert.equal(released.tasks[0].activeRun, null)
  assert.deepEqual(released.queue, [])
  assert.deepEqual(released.deliveries, [])
  assert.equal(released.runs.length, 1)
  const stoppedRecord = released.runs[0]
  const event = released.tasks[0].activity.find(entry => entry.action === 'stop-requested' && entry.runId === running.runId)
  const originalStop = { ...ids, runId: running.runId, commandId: event.commandId, expectedVersion: event.version - 1, force: false }
  assert.equal(stoppedRecord.admission.runId, running.runId)
  assert.equal(stoppedRecord.state, 'interrupted')
  assert.equal(stoppedRecord.endReason, 'operator stopped runtime')
  assert.deepEqual(stoppedRecord.exitEvidence, { runtimeId: stoppedRecord.admission.runtimeId, source: 'SDK launchd resource coalition' })
  assert.equal(nextNative.requests.length, 0)
  await server.stop()
  server = await boot(true)
  const { payload: reopened } = JSON.parse(await server.rpc('exportBackup', {}))
  assert.deepEqual(reopened, released)
  assert.equal((await server.rpc('detail', ids)).task.status, 'blocked')
  assert.deepEqual([native.requests.length, nextNative.requests.length], [2, 0])
  await startStoppedNativeTask(server.url, server.cookie, label(nextExecutor), running, {
    edit: () => writeFile(join(running.workspace, 'handoff-confirmation.txt'), 'Operator updated the workspace\n'),
    async checkRejected() {
      const rejected = await server.rpc('detail', ids)
      assert.equal(rejected.task.status, 'todo')
      assert.deepEqual(rejected.runs.map(run => run.runId), [running.runId])
      assert.equal(nextNative.requests.length, 0)
    },
  })
  await nextNative.waitForHeldRequest()
  assert.ok(!JSON.stringify(nextNative.requests[0].body).includes(handoffLine))
  nextNative.confirmFileResult(handoffLine)
  const active = await pollRun(server.rpc, projectId, task.id, run => run.runId !== running.runId && run.state === 'running' && run.receipt)
  const { task: beforeReplay, activity } = await server.rpc('detail', ids)
  await server.rpc('stopRun', { request: originalStop })
  await server.rpc('recheckRunStop', { ...ids, runId: running.runId })
  await assert.rejects(server.rpc('stopRun', { request: { ...originalStop, commandId: randomUUID(), expectedVersion: beforeReplay.version, force: true } }),
    /runtime no longer owns this run/)
  await assert.rejects(server.rpc('stopRun', { request: { ...originalStop, runId: active.runId } }), /command identity reused/)
  const afterReplay = await server.rpc('detail', ids)
  assert.deepEqual(afterReplay.activity, activity)
  assert.deepEqual(afterReplay.task, beforeReplay)
  assert.equal(afterReplay.runs.at(-1).control, 'normal')
  await assert.rejects(server.rpc('exportBackup', {}), /wait for the active Run to exit/)
  successorReply.resolve()
  const successor = await pollRun(server.rpc, projectId, task.id, run => run.runId === active.runId && ['finished', 'failed', 'interrupted'].includes(run.state))
  assert.equal(successor.state, 'finished', successor.endReason)
  assert.equal(successor.workspace, running.workspace)
  assert.equal(successor.authorization.executor, nextExecutor)
  assert.notEqual(successor.authorization.commandId, running.authorization.commandId)
  assert.equal(successor.mode, 'fresh')
  assert.notEqual(successor.sessionId, running.sessionId)
  assert.equal(successor.previousCheckpoint.runId, running.runId)
  assert.equal(successor.previousCheckpoint.delivery, null)
  const detail = await server.rpc('detail', ids)
  assert.deepEqual(detail.runs.map(row => row.state), ['interrupted', 'finished'])
  assert.deepEqual(detail.deliveries.map(row => row.runId), [successor.runId])
  assert.deepEqual(detail.reviews, [])
  assert.equal(detail.task.status, 'in_review')
  assert.deepEqual([native.requests.length, nextNative.requests.length, modelRequests.length], [2, 2, 0])
  const inventory = await server.rpc('deliveryDetail', { ...ids, deliveryId: detail.deliveries[0].id })
  assert.ok(inventory.code.files.some(file => file.path === 'notes.txt' && file.status === 'modified'))
  assert.equal(await readFile(join(successor.workspace, 'notes.txt'), 'utf8'), handoffLine + '\n')
  const { payload } = JSON.parse(await server.rpc('exportBackup', {}))
  assert.deepEqual(payload.runs.find(run => run.admission.runId === running.runId), stoppedRecord)
  const newLease = payload.runs.find(run => run.admission.runId === successor.runId).generation
  assert.ok(stoppedRecord.generation > 0 && newLease > stoppedRecord.generation)
  const stopped = detail.runs[0]
  assert.equal(stopped.exitSource, stoppedRecord.exitEvidence.source)
  const handoff = JSON.parse(await server.rpc('exportHandoff', { projectId }))
  const exported = handoff.runs.find(run => run.runId === stopped.runId)
  assert.deepEqual([exported.endReason, exported.exitSource], [stopped.endReason, stopped.exitSource])
  assert.ok(!JSON.stringify(handoff).includes(stoppedRecord.admission.runtimeId))
  await server.stop()
  server = await boot(true)
  assert.deepEqual(await server.rpc('detail', ids), detail)
  await restoreNativeHandoff(ids, detail, successor.runId)
  await inspectNativeResubmission(server.url, server.cookie, /Native delivery · Delivery 1/, { stoppedRun: stopped, freshHost: true })
  assert.deepEqual([native.requests.length, nextNative.requests.length, modelRequests.length], [2, 2, 0])
  return { executors: [nativeExecutor, nextExecutor], generations: [stoppedRecord.generation, newLease],
    reopenedBeforeAuthorization: true, staleWorkspaceRejected: true, readPredecessorEdit: true, exitSource: stoppedRecord.exitEvidence.source,
    runStates: ['interrupted', 'finished'], deliveries: 1, restoredState: detail.task.status, backupRestored: true, wrongCheckpointRejected: true }
}

async function verifyNativeSwitch() {
  const { queueNativeRun, returnAndStartNativeRun, inspectNativeResubmission } = await import('./taskboard-browser.mjs')
  const firstMaterial = randomUUID()
  await queueNativeRun(server.url, server.cookie, await realpath(projectRoot), 'Codex', firstMaterial)
  const [project] = await server.rpc('listProjects', {})
  const projectId = project.id
  const [task] = await server.rpc('listTasks', { projectId, includeArchived: false })
  const ids = { projectId, taskId: task.id }
  const settled = run => ['finished', 'interrupted', 'failed'].includes(run.state)
  const original = await pollRun(server.rpc, projectId, task.id, settled)
  assert.equal(original.state, 'finished', original.endReason)
  assert.equal(original.authorization.executor, 'codex')
  assert.equal(original.authorization.persistNativeThread, true)
  assert.ok(original.nativeCheckpoint.threadId)
  const first = await server.rpc('detail', ids)
  const [delivery] = first.deliveries
  assert.equal(delivery.runId, original.runId)
  const feedback = 'Review the original requirements in a new Codely session.'
  await returnAndStartNativeRun(server.url, server.cookie, 'Codely', feedback, { delivery, async checkReturned() {
    const returned = await server.rpc('detail', ids)
    const confirmation = await server.rpc('inspectProject', { projectId })
    await assert.rejects(server.rpc('startRun', { request: { ...ids, expectedVersion: returned.task.version, commandId: randomUUID(),
      previousRun: original.runId, nativeExecutor: 'codely', mode: 'resume', confirmation, confirmedRoute: original.route,
      retainCodelyHistory: true, materials: [] } }), /Codely continuation requires a retained previous Run/)
    assert.deepEqual(await server.rpc('detail', ids), returned)
    assert.equal(nextNative.requests.length, 0)
  } })
  const successor = await pollRun(server.rpc, projectId, task.id, run => run.runId !== original.runId && settled(run))
  assert.equal(successor.state, 'finished', successor.endReason)
  assert.equal(successor.mode, 'fresh')
  assert.equal(successor.previousRun, original.runId)
  assert.notEqual(successor.sessionId, original.sessionId)
  assert.equal(successor.authorization.executor, 'codely')
  assert.equal(successor.authorization.retainCodelyHistory, true)
  assert.notEqual(successor.authorization.commandId, original.authorization.commandId)
  assert.equal(successor.nativeCheckpoint, undefined)
  assert.ok(successor.codelyCheckpoint.sessionId)
  assert.notEqual(successor.codelyCheckpoint.sessionId, original.nativeCheckpoint.threadId)
  assert.deepEqual(native.requests.map(request => request.path), ['/v1/responses'])
  assert.deepEqual(nextNative.requests.map(request => request.path), ['/v1/chat/completions'])
  const messages = nextNative.requests[0].body.messages
  assert.ok(messages.some(row => row.role === 'user' && JSON.stringify(row.content).includes(feedback)))
  assert.ok(JSON.stringify(native.requests[0].body.input).includes(firstMaterial))
  assert.ok(!JSON.stringify(messages).includes(firstMaterial))
  assert.ok(!JSON.stringify(messages).includes('Checked the task requirements'))
  assert.equal(modelRequests.length, 0)
  const detail = await server.rpc('detail', ids)
  assert.deepEqual(detail.runs, [original, successor])
  assert.equal(detail.task.status, 'in_review')
  assert.deepEqual(detail.deliveries.map(row => [row.runId, row.version]), [[original.runId, 1], [successor.runId, 2]])
  assert.deepEqual(detail.reviews.map(row => [row.deliveryId, row.verdict, row.feedback]), [[delivery.id, 'return', feedback]])
  const spec = await server.rpc('runTaskSpec', { ...ids, runId: successor.runId })
  assert.deepEqual(spec.previousCheckpoint.delivery, { id: delivery.id, version: delivery.version, snapshot: delivery.snapshot })
  assert.equal(spec.previousCheckpoint.runId, original.runId)
  await server.stop()
  server = await boot(true)
  assert.deepEqual(await server.rpc('detail', ids), detail)
  await restoreNativeHandoff(ids, detail, successor.runId)
  assert.deepEqual(await server.rpc('runTaskSpec', { ...ids, runId: successor.runId }), spec)
  await inspectNativeResubmission(server.url, server.cookie, /Native delivery · Delivery 2/, { accept: true, freshHost: true })
  const accepted = await server.rpc('detail', ids)
  assert.equal(accepted.task.status, 'done')
  assert.deepEqual(accepted.reviews.map(review => [review.deliveryId, review.verdict]),
    [[delivery.id, 'return'], [detail.deliveries[1].id, 'accept']])
  await server.stop()
  server = await boot(true, join(root, 'handoff-restored'))
  assert.deepEqual(await server.rpc('detail', ids), accepted)
  assert.deepEqual([native.requests.length, nextNative.requests.length, modelRequests.length], [1, 1, 0])
  return { executors: ['codex', 'codely'], freshSessions: 2, crossExecutorResumeRejected: true,
    linkedDeliveryVersion: delivery.version, decisions: ['return', 'accept'], restoredState: detail.task.status,
    backupRestored: true, wrongCheckpointRejected: true, acceptedAfterRestart: accepted.task.status }
}

async function createProjectBaseline() {
  const globalConfig = join(root, 'git-global.cfg')
  await writeFile(globalConfig, '')
  const git = async (...args) => promisify(execFile)('git', args, {
    cwd: projectRoot, env: { PATH: process.env.PATH, HOME: root, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: globalConfig },
  })
  await git('init', '-b', 'main')
  if (deliveryProbe || browserRunProbe || nativeFileAccess || interruptedSwitch || codelyMultiUsage) {
    await writeFile(join(projectRoot, 'notes.txt'), 'baseline\n')
    await git('add', 'notes.txt')
    if (browserRunProbe) {
      await writeFile(join(projectRoot, 'package.json'), JSON.stringify({ private: true, scripts: { test: 'node check.mjs', build: 'node check.mjs build',
        ...(customScript && { [customScript.name]: noModelReview ? 'node check.mjs' : 'node check.mjs build' }) } }))
      await writeFile(join(projectRoot, 'check.mjs'), [
        "import { readFileSync } from 'node:fs'",
        "const contents = readFileSync('notes.txt', 'utf8').trim()",
        "process.exitCode = process.argv[2] === 'build' ? (contents === 'corrected browser work' ? 0 : 17) : (contents === 'reviewed browser work' ? 0 : 9)",
      ].join('\n'))
      await git('add', 'check.mjs', 'package.json')
    }
  }
  await git('-c', 'user.name=Taskboard fixture', '-c', 'user.email=fixture@localhost', 'commit', '--allow-empty', '--no-gpg-sign', '-m', 'Fixture baseline')
}

try {
  if (picker !== pickerSource) await copyFile(pickerSource, picker)
  if (runUsageProbe) usageReplay = await readRunUsageReplay()
  if (parallel || resume || deliveryProbe || browserRunProbe || milestoneProbe || nativeExecutor || missingPreference) await createProjectBaseline()
  if (scriptScope) await writeFile(join(projectRoot, 'package.json'), JSON.stringify({ private: true, scripts: { test: 'node taskboard-scope-tool.mjs' } }))
  if (macosScope) await copyFile(new URL('./taskboard-mac-scope-tool.mjs', import.meta.url), scopeToolPath)
  const sdkPatches = lostReceipt || hostCrashLostReceipt || windowsJobCrash || failedRecovery ? [await lossOfSdkReplyPatch()]
    : hostCrashBeforeReceipt ? [await withholdSdkPromptPatch()] : liveTurnOwnership ? [await prependIndependentPromptPatch()] : []
  if (parallel || denied || resume || macosScope || windowsJobCrash || hostCrashBeforeReceipt || interactionProbe || disconnectProbe || projectMemoryProbe || runContextProbe
    || taskBudgetProbe
    || missingPreference || nativeExecutor || milestoneProbe || taskToolsProbe || deliveryProbe || browserRunProbe || failedRetryProbe || liveTurnOwnership || prDelivery) {
    const invalid = join(root, 'invalid-approval.yml')
    if (denied) await writeFile(invalid, '- id: approval\n  config:\n    policy: invalid-test-policy\n')
    await once(model.listen(0, '127.0.0.1'), 'listening')
    // Delivery uses only SDK-local filesystem and Taskboard handlers.
    const noChildTools = resume || projectMemoryProbe || runContextProbe || taskBudgetProbe || milestoneProbe || (deliveryProbe && !backupProbe)
    const scopeFixture = noChildTools && !hasNativeScope ? 'taskboard-text-only-scope' : undefined
    const patches = denied ? [invalid] : interactionProbe || browserRunProbe ? [await interactionPatch()] : disconnectProbe ? [await disconnectPatch()] : sdkPatches
    if (runUsageProbe) {
      const patch = join(root, 'request-accounting.yml')
      await copyFile(new URL('../../../cli/config/examples/request-accounting.yml', import.meta.url), patch)
      patches.push(patch)
    }
    if (taskBudgetProbe) {
      const readme = await readFile(new URL('../../../../packages/api/taskboard-controller/README.md', import.meta.url), 'utf8')
      const block = readme.split('### Limit work per task')[1].match(/^```yaml\n([\s\S]+?)\n```/m)?.[1]
      assert.ok(block, 'Taskboard README contains the task budget patch')
      const budget = join(root, 'task-budget.yml')
      await writeFile(budget, block.replace('/absolute/private/taskboard-requests.db', JSON.stringify(join(root, 'requests.db')))
        .replace('maxRequests: 10', 'maxRequests: 1'))
      patches.push(budget)
    }
    if (nativeExecutor) {
      const { nativeFixture } = await import('./taskboard-native.mjs')
      native = await nativeFixture(nativeExecutor, root, installedCliIndex !== -1, {
        reportUsage: codelyUsageProbe, recordLocalUsage: codelyLocalUsage,
        fileAccess: interruptedSwitch ? 'write' : nativeFileAccess,
        workspace: interruptedSwitch || codelyMultiUsage ? projectRoot : nativeFileWorkspace?.promise,
        line: handoffLine, holdFileResult: interruptedSwitch,
      })
      if (nativeSwitch || interruptedSwitch || defaultPreference) {
        nextNative = await nativeFixture(nextExecutor, root, installedCliIndex !== -1,
          interruptedSwitch ? { fileAccess: 'read', workspace: projectRoot, replyGate: successorReply.promise } : {})
      }
    }
    await writeExecutionPatch(`http://127.0.0.1:${model.address().port}`, patches, scopeFixture)
  } else if (openaiDeployment) {
    await once(model.listen(0, '127.0.0.1'), 'listening')
    const readme = await readFile(new URL('../../../../packages/api/taskboard-controller/README.md', import.meta.url), 'utf8')
    const section = readme.split('### Use OpenAI for Taskboard Runs')[1].split('### ')[0]
    const patches = [...section.matchAll(/^```yaml\n([\s\S]+?)\n```/gm)].map(match => match[1])
    assert.equal(patches.length, 2)
    const sdkPatch = join(root, 'openai-sdk.yml')
    const keyReference = 'apiKeyEnv: OPENAI_API_KEY'
    assert.ok(patches[0].includes(keyReference))
    await writeFile(sdkPatch, patches[0].replace(keyReference, `${keyReference}\n        baseURL: http://127.0.0.1:${model.address().port}/v1`))
    const webPatch = patches[1].replace('/absolute/private/taskboard-sessions', JSON.stringify(join(root, 'sessions')))
      .replace('/absolute/private/taskboard-openai-sdk.yml', JSON.stringify(sdkPatch))
    await writeFile(executionPatch, sdkPatchChange ? webPatch.replace('dispatch: true', 'dispatch: false') : webPatch)
  } else if (deploymentProbe) {
    const readme = new URL('../../../../packages/api/taskboard-controller/README.md', import.meta.url)
    const yaml = (await readFile(readme, 'utf8')).match(/^```yaml\n([-] id: taskboard-controller[\s\S]+?)\n```/m)?.[1]
    assert.ok(yaml, 'deployment guide contains the actual Taskboard patch')
    await writeFile(executionPatch, yaml.replace('/absolute/private/taskboard-sessions', JSON.stringify(join(root, 'sessions'))) + '\n')
  } else {
    await writeExecutionPatch(undefined, sdkPatches)
  }
  const deploymentEnvironment = openaiDeployment ? { OPENAI_API_KEY: openaiFixtureCredential }
    : deploymentProbe ? { DEEPSEEK_API_KEY: 'deployment-fixture' } : {}
  server = await boot(!previousCli, undefined, deploymentEnvironment, previousCli ?? cli)
  if (previousCli) {
    console.log(JSON.stringify(await verifyUpgrade(previousCli)))
  } else if (prDelivery) {
    const projectId = randomUUID(), taskId = randomUUID()
    await server.rpc('createProject', { request: { commandId: randomUUID(), expectedVersion: 0,
      project: { id: projectId, title: 'TBOARD-11 PR and CI', root: projectRoot } } })
    const confirmation = await server.rpc('inspectProject', { projectId })
    assert.equal(confirmation.dirty, false)
    await server.rpc('createTask', { request: { projectId, taskId, commandId: randomUUID(), expectedVersion: 0, requirements: {
      title: 'Verify commit and workflow evidence', description: 'Review the exact commit, hosted CI result and sealed delivery before accepting.',
      acceptance: ['The receipt verifier passes its behavior tests on the delivered commit'], labels: [], priority: 'normal',
    } } })
    await server.rpc('planTask', { request: { projectId, taskId, commandId: randomUUID(), expectedVersion: 1 } })
    await server.rpc('startRun', { request: { projectId, taskId, commandId: randomUUID(), expectedVersion: 2,
      confirmation, previousRun: null, materials: [] } })
    await pollRun(server.rpc, projectId, taskId, run => run.state === 'finished')
    const after = await server.rpc('detail', { projectId, taskId })
    assert.equal(after.task.status, 'in_review')
    assert.equal(after.reviews.length, 0)
    const deliveryId = after.deliveries[0].id
    const delivery = await server.rpc('deliveryDetail', { projectId, taskId, deliveryId })
    assert.equal(delivery.code.head, publishedCommit)
    assert.ok(delivery.code.files.some(file => file.path === 'scripts/taskboard/delivery-ci.mjs'))
    await writeFile(join(root, 'handoff.json'), await server.rpc('exportHandoff', { projectId }), { mode: 0o600 })
    await writeExecutionPatch(undefined)
    console.log(JSON.stringify({ root, projectId, taskId, deliveryId, commit: publishedCommit, snapshot: delivery.snapshot,
      taskStatus: after.task.status, reviews: after.reviews.length }))
  } else if (addReceipt) {
    const receipt = JSON.parse(await readFile(join(root, 'ci-receipt.json'), 'utf8'))
    const { projectId, taskId, deliveryId } = receipt
    const detail = await server.rpc('detail', { projectId, taskId })
    const delivery = await server.rpc('deliveryDetail', { projectId, taskId, deliveryId })
    assert.equal(delivery.code.head, receipt.commit)
    assert.equal(delivery.snapshot, receipt.snapshot)
    const text = ['Delivery ' + deliveryId, receipt.pullRequest,
      'https://github.com/' + receipt.repository + '/commit/' + receipt.commit,
      receipt.ci.workflow + ' (' + receipt.ci.conclusion + ')', receipt.ci.url].filter(Boolean).join(' · ')
    if (!detail.activity.some(entry => entry.comment === text)) {
      await server.rpc('comment', { request: { projectId, taskId, commandId: randomUUID(), expectedVersion: detail.task.version, text } })
    }
    const after = await server.rpc('detail', { projectId, taskId })
    assert.ok(after.activity.some(entry => entry.comment === text))
    assert.deepEqual(after.reviews, detail.reviews)
    assert.equal(after.task.status, detail.task.status)
    await writeFile(join(root, 'handoff.json'), await server.rpc('exportHandoff', { projectId }), { mode: 0o600 })
    console.log(JSON.stringify({ taskStatus: after.task.status, reviews: after.reviews.length, ciRecorded: true }))
  } else if (process.argv.includes('--team-import')) {
    const path = process.argv[process.argv.indexOf('--team-import') + 1]
    assert.ok(path && !path.startsWith('--'), 'provide the source team fixture backup')
    console.log(JSON.stringify(await receiveTeamFixture(path)))
  } else if (missingPreference || defaultPreference) {
    const { verifyExecutorPreference } = await import('./taskboard-browser.mjs')
    const revisedDescription = 'Read the revised fixture requirements'
    const revisedTask = await verifyExecutorPreference(server.url, server.cookie, await realpath(projectRoot), missingPreference, async () => {
      const [project] = await server.rpc('listProjects', {})
      const [task] = await server.rpc('listTasks', { projectId: project.id, includeArchived: false })
      const { title, acceptance, labels, priority } = task
      const ids = { projectId: project.id, taskId: task.id }
      await server.rpc('editTask', { request: { ...ids, expectedVersion: task.version, commandId: randomUUID(),
        requirements: { title, acceptance, labels, priority, description: revisedDescription } } })
      const { task: revised, runs } = await server.rpc('detail', ids)
      assert.equal(revised.revision, task.revision + 1)
      assert.deepEqual(runs, [])
      assert.deepEqual([native?.requests.length ?? 0, nextNative?.requests.length ?? 0, modelRequests.length], [0, 0, 0])
      return revised
    })
    const [project] = await server.rpc('listProjects', {})
    const tasks = await server.rpc('listTasks', { projectId: project.id, includeArchived: false })
    if (missingPreference) {
      assert.equal(tasks.length, 1)
      assert.deepEqual((await server.rpc('detail', { projectId: project.id, taskId: tasks[0].id })).runs, [])
    } else {
      assert.ok(revisedTask)
      assert.equal(tasks.length, 2)
      for (const task of tasks) {
        const { runs, reviews } = await server.rpc('detail', { projectId: project.id, taskId: task.id })
        assert.equal(runs.length, 1)
        assert.equal(runs[0].authorization.executor, task.title === 'Override once' ? 'codex' : 'codely')
        assert.equal(runs[0].authorization.routeSelection, 'operator-confirmed')
        assert.deepEqual(runs[0].route, { provider: 'deepseek-official', model: 'deepseek-v4-pro' })
        assert.equal(task.status, 'in_review')
        assert.deepEqual(reviews, [])
        if (task.id === revisedTask.id) {
          const spec = await server.rpc('runTaskSpec', { projectId: project.id, taskId: task.id, runId: runs[0].runId })
          assert.equal(spec.revision, revisedTask.revision)
          assert.equal(spec.input.description, revisedDescription)
        }
      }
      assert.deepEqual([native.requests.length, nextNative.requests.length], [1, 1])
      const input = JSON.stringify(native.requests[0].body.input)
      assert.ok(input.includes(revisedDescription))
      assert.ok(!input.includes('Read the confirmed fixture requirements'))
    }
    assert.equal(modelRequests.length, 0)
    console.log(JSON.stringify({ defaultExecutor: 'codely', missing: missingPreference, runs: missingPreference ? 0 : tasks.length,
      ...(revisedTask && { confirmedRevision: revisedTask.revision }) }))
  } else if (interruptedSwitch) {
    console.log(JSON.stringify(await verifyInterruptedSwitch()))
  } else if (nativeSwitch) {
    console.log(JSON.stringify(await verifyNativeSwitch()))
  } else if (codelyUsageProbe) {
    const { queueNativeRun, verifyCodelyRunUsage } = await import('./taskboard-browser.mjs')
    await queueNativeRun(server.url, server.cookie, await realpath(projectRoot), 'Codely')
    const [project] = await server.rpc('listProjects', {})
    const [task] = await server.rpc('listTasks', { projectId: project.id, includeArchived: false })
    const run = await pollRun(server.rpc, project.id, task.id, row => ['finished', 'failed', 'interrupted'].includes(row.state))
    assert.equal(run.authorization.executor, 'codely')
    if (codelyCrashUsage) {
      const evidence = await native.usageEvidence()
      assert.equal(run.state, 'failed')
      assert.equal(evidence.model.length, 1)
      assert.ok(evidence.acp.some(row => row.event === 'process_killed' && row.signal === 'SIGKILL'))
      assert.ok(!evidence.acp.some(row => row.event === 'prompt_response' || row.event === 'replace_history'))
      assert.equal(run.codelyCheckpoint, undefined)
      assert.equal(run.nativeUsage, undefined)
      const label = await verifyCodelyRunUsage(server.url, server.cookie, undefined)
      console.log(JSON.stringify({ ...evidence, workbench: { state: run.state, nativeUsage: null, label } }))
    } else if (codelyLocalUsage) {
      assert.equal(run.state, 'finished', JSON.stringify(run.endReason))
      const { hashEvidence, inspectCodelyHistory } = await import('./taskboard-codely-usage-history.mjs')
      const { nativeSession } = await import('./taskboard-native.mjs')
      const pick = row => ({ runId: row.runId, previousRun: row.previousRun, receipt: row.receipt,
        sdkSessionId: row.sessionId, codelyCheckpoint: row.codelyCheckpoint, nativeUsage: row.nativeUsage ?? null })
      assert.ok(run.codelyCheckpoint)
      const firstLabel = await verifyCodelyRunUsage(server.url, server.cookie, run.nativeUsage)
      const first = await inspectCodelyHistory(join(root, 'codely-home'), run.codelyCheckpoint.sessionId, run.workspace)
      await server.stop()
      server = await boot(true)
      const restored = await pollRun(server.rpc, project.id, task.id, row => row.runId === run.runId)
      assert.deepEqual(restored.nativeUsage, run.nativeUsage)
      const { returnAndStartNativeRun } = await import('./taskboard-browser.mjs')
      await returnAndStartNativeRun(server.url, server.cookie, 'Codely', 'Review the next Codely usage sample.', undefined, false)
      const next = await pollRun(server.rpc, project.id, task.id, row => row.runId !== run.runId && ['finished', 'failed', 'interrupted'].includes(row.state))
      assert.equal(next.state, 'finished', JSON.stringify(next.endReason))
      assert.equal(next.previousRun, run.runId)
      assert.equal(next.codelyCheckpoint?.sessionId, run.codelyCheckpoint.sessionId)
      assert.notEqual(next.codelyCheckpoint?.digest, run.codelyCheckpoint.digest)
      const nextLabel = await verifyCodelyRunUsage(server.url, server.cookie, next.nativeUsage)
      const second = await inspectCodelyHistory(join(root, 'codely-home'), run.codelyCheckpoint.sessionId, next.workspace)
      const evidence = await native.usageEvidence()
      assert.equal(evidence.model.length, codelyMultiUsage ? 3 : 2)
      assert.equal(modelRequests.length, 0)
      assert.deepEqual(second.messages.filter(message => message.seq <= first.lastSeq), first.messages)
      const prompts = evidence.acp.filter(row => row.event === 'prompt_start')
      const links = await nativeSession(root, run.sessionId, events => [run, next].map((row, index) => {
        const input = events.flatMap(event => event.type === 'agent/inbox/spliced' ? event.data.inserted : [])
          .find(message => message.id === row.receipt)
        assert.ok(input)
        const text = input.content.find(part => part.type === 'text')
        assert.ok(text)
        const inputHash = hashEvidence(text.text)
        assert.equal(inputHash, prompts[index].inputHash)
        assert.equal(row.codelyCheckpoint.sessionId, prompts[index].sessionId)
        const replay = evidence.acp.find(event => event.event === 'replace_history' && event.digest === row.codelyCheckpoint.digest)
        assert.ok(replay)
        const user = replay.messages.findLast(message => message.role === 'user')
        const reply = replay.messages.at(-1)
        assert.equal(user?.textHash, inputHash)
        assert.equal(reply?.role, 'assistant')
        const journal = index === 0 ? first : second
        const storedUser = journal.messages.find(message => message.id === user.id)
        const storedReply = journal.messages.find(message => message.id === reply.id)
        assert.ok(storedUser && storedReply && storedUser.seq < storedReply.seq)
        assert.equal(storedUser.contentHash, inputHash)
        assert.equal(storedReply.contentHash, reply.textHash)
        const writes = journal.messages.filter(message => message.seq > storedUser.seq && message.seq <= storedReply.seq && message.tokens)
        const usageRows = [...new Map(writes.map(message => [message.id, message])).values()]
        if (codelyMultiUsage && index === 0) {
          assert.ok(writes.length > usageRows.length)
          const toolId = evidence.acp.find(event => event.event === 'tool_call')?.toolCallId
          assert.ok(toolId && usageRows.some(message => message.toolCalls?.some(tool => tool.id === toolId)))
          assert.equal(row.nativeActivity.completed, 1)
        }
        assert.deepEqual(row.nativeUsage, usageRows.reduce((totals, { tokens }) => ({
          source: 'codely-journal', inputTokens: totals.inputTokens + tokens.input, outputTokens: totals.outputTokens + tokens.output,
          totalTokens: totals.totalTokens + tokens.total,
        }), { source: 'codely-journal', inputTokens: 0, outputTokens: 0, totalTokens: 0 }))
        return { inputHash, checkpointMatchesAcpHistory: true, nativeUserId: user.id, nativeReplyId: reply.id,
          firstSeq: storedUser.seq, lastSeq: storedReply.seq,
          usageRows: usageRows.map(message => ({ id: message.id, seq: message.seq, tokens: message.tokens })) }

      }))
      const measured = links.flatMap(link => link.usageRows.map(({ tokens }) => ({
        prompt_tokens: tokens.input, completion_tokens: tokens.output, total_tokens: tokens.total,
      })))
      assert.deepEqual(measured, evidence.model.map(row => row.usage))
      const backup = codelyBackupUsage ? await verifyAcceptedCodelyBackup({ projectId: project.id, taskId: task.id }, run, next, pick) : undefined
      console.log(JSON.stringify({ ...evidence, workbench: [pick(run), pick(next)], labels: [firstLabel, nextLabel], local: [first, second], links, backup }))
    } else {
      assert.equal(run.state, 'finished', JSON.stringify(run.endReason))
      const evidence = await native.usageEvidence()
      assert.equal(evidence.model.length, 1)
      assert.equal(evidence.model[0].stream, true)
      const responses = evidence.acp.filter(row => row.event === 'prompt_response')
      assert.equal(responses.length, 1)
      assert.equal(responses[0].stopReason, 'end_turn')
      const usage = evidence.model[0].usage
      assert.deepEqual(run.nativeUsage, { source: 'codely-journal', inputTokens: usage.prompt_tokens,
        outputTokens: usage.completion_tokens, totalTokens: usage.total_tokens })
      const shown = await verifyCodelyRunUsage(server.url, server.cookie, run.nativeUsage)
      assert.equal(modelRequests.length, 0)
      console.log(JSON.stringify({ ...evidence, workbench: { runUsage: run.nativeUsage ?? null, label: shown } }))
    }
  } else if (nativeFileAccess && nativeExecutor) {
    const projectId = randomUUID(), taskId = randomUUID()
    const ids = { projectId, taskId }
    const title = 'Native file evidence', projectTitle = 'Native file project'
    await server.rpc('createProject', { request: { commandId: randomUUID(), expectedVersion: 0,
      project: { id: projectId, title: projectTitle, root: projectRoot } } })
    await server.rpc('createTask', { request: { ...ids, commandId: randomUUID(), expectedVersion: 0, requirements: {
      title, description: 'Use the native file tool to replace notes.txt with the line native edit. Report the actual outcome.',
      acceptance: ['Update notes.txt'], priority: 'normal', labels: [],
    } } })
    await server.rpc('planTask', { request: { ...ids, commandId: randomUUID(), expectedVersion: 1 } })
    const { provider, model: configuredModel } = await server.rpc('executionRoute', { projectId })
    const { runId } = await server.rpc('startRun', { request: { ...ids, commandId: randomUUID(), expectedVersion: 2, confirmation: null,
      previousRun: null, materials: [], confirmedRoute: { provider, model: configuredModel }, nativeExecutor } })
    const spec = await server.rpc('runTaskSpec', { ...ids, runId })
    nativeFileWorkspace.resolve(spec.workspace.directory)
    const run = await pollRun(server.rpc, projectId, taskId, item => ['finished', 'failed', 'interrupted'].includes(item.state))
    assert.equal(run.state, 'finished', JSON.stringify(run.endReason))
    assert.equal(run.authorization.executor, nativeExecutor)
    native.confirmFileResult()
    const expectedActivity = nativeExecutor === 'codex'
      ? { write: { command: 1, completed: 1 }, deny: {} }
      : { write: { otherTool: 1, allowed: 1, completed: 1 }, deny: { otherTool: 1, denied: 1, failed: 1 } }
    assert.deepEqual(run.nativeActivity, expectedActivity[nativeFileAccess])
    if (nativeExecutor === 'codex') {
      assert.deepEqual(run.nativeUsage, { source: 'codex-thread-delta', inputTokens: 20, outputTokens: 6, totalTokens: 26 })
    }
    const archive = JSON.parse(await server.rpc('exportBackup', {}))
    assert.deepEqual(archive.payload.runs.find(row => row.admission.runId === runId).nativeActivity, run.nativeActivity)
    const handoff = JSON.parse(await server.rpc('exportHandoff', { projectId }))
    assert.deepEqual(handoff.runs.find(row => row.runId === runId).nativeActivity, run.nativeActivity)
    assert.deepEqual(handoff.runs.find(row => row.runId === runId).nativeUsage, run.nativeUsage)
    await server.stop()
    server = await boot(true)
    const recovered = await server.rpc('detail', ids)
    assert.deepEqual(recovered.runs.find(row => row.runId === runId).nativeActivity, run.nativeActivity)
    const written = nativeFileAccess === 'write'
    assert.notEqual(await realpath(run.workspace), await realpath(projectRoot))
    assert.equal(await readFile(join(run.workspace, 'notes.txt'), 'utf8'), written ? 'native edit\n' : 'baseline\n')
    assert.equal(await readFile(join(projectRoot, 'notes.txt'), 'utf8'), 'baseline\n')
    const detail = await server.rpc('detail', ids)
    assert.equal(detail.task.status, 'in_review')
    assert.equal(detail.reviews.length, 0)
    assert.equal(detail.deliveries.length, 1)
    const [submission] = detail.deliveries
    assert.equal(submission.runId, runId)
    const target = { ...ids, deliveryId: submission.id }
    const delivery = await server.rpc('deliveryDetail', target)
    assert.equal(delivery.code.fingerprint, submission.snapshot)
    assert.equal(delivery.verification[0].status, written ? 'passed' : 'failed')
    assert.deepEqual(delivery.code.files, written ? [{ path: 'notes.txt', status: 'modified' }] : [])
    let patch
    if (written) {
      const diff = await server.rpc('deliveryDiff', { ...target, path: 'notes.txt' })
      assert.equal(diff.kind, 'patch')
      assert.match(diff.text, /-baseline\n\+native edit/)
      patch = diff.text
    }
    const { inspectNativeFileReview } = await import('./taskboard-browser.mjs')
    await inspectNativeFileReview(server.url, server.cookie, projectTitle, title, submission.summary, patch, run.nativeActivity, run.nativeUsage)
    assert.equal((await server.rpc('detail', ids)).reviews.length, 0)
    assert.equal(modelRequests.length, 0)
    await server.stop()
    server = await boot(true, join(root, 'restored-native-file'))
    const foreign = structuredClone(archive)
    foreign.payload.runs[0].admission.authorization.executor = 'dsh-sdk'
    await assert.rejects(server.rpc('restoreBackup', { archive: encodeBackup(foreign) }), /invalid native activity owner/)
    await server.rpc('restoreBackup', { archive: JSON.stringify(archive) })
    const restored = await server.rpc('detail', ids)
    const restoredRun = restored.runs.find(row => row.runId === runId)
    assert.deepEqual(restoredRun.nativeActivity, run.nativeActivity)
    assert.deepEqual(restoredRun.nativeUsage, run.nativeUsage)
    assert.equal(restored.task.status, 'in_review')
    assert.deepEqual(restored.reviews, [])
    if (nativeExecutor === 'codex' && nativeFileAccess === 'deny') {
      const invalid = structuredClone(archive)
      invalid.payload.runs[0].nativeUsage.source = 'acp-prompt'
      delete archive.payload.runs[0].nativeActivity
      delete archive.payload.runs[0].nativeUsage
      await server.stop()
      server = await boot(true, join(root, 'legacy-native-file'))
      await assert.rejects(server.rpc('restoreBackup', { archive: encodeBackup(invalid) }), /invalid native usage owner/)
      await server.rpc('restoreBackup', { archive: encodeBackup(archive) })
      const legacy = await server.rpc('detail', ids)
      assert.equal(Object.hasOwn(legacy.runs[0], 'nativeActivity'), false)
      assert.equal(Object.hasOwn(legacy.runs[0], 'nativeUsage'), false)
      assert.equal(legacy.task.status, 'in_review')
    }
    console.log(JSON.stringify({ executor: nativeExecutor, fileAccess: nativeFileAccess, nativeActivity: run.nativeActivity, changedFiles: delivery.code.files.length, pendingHumanReview: true }))
  } else if (nativeExecutor) {
    const originalOverlay = await readFile(native.overlay)
    const { queueNativeRun, returnAndStartNativeRun, inspectNativeResubmission } = await import('./taskboard-browser.mjs')
    await queueNativeRun(server.url, server.cookie, await realpath(projectRoot), nativeExecutor === 'codex' ? 'Codex' : 'Codely')
    const [project] = await server.rpc('listProjects', {})
    const projectId = project.id
    const [task] = await server.rpc('listTasks', { projectId, includeArchived: false })
    const ids = { projectId, taskId: task.id }
    const settled = run => ['finished', 'interrupted', 'failed'].includes(run.state)
    await pollRun(server.rpc, projectId, task.id, settled)
    const detail = await server.rpc('detail', ids)
    const { nativeSession } = await import('./taskboard-native.mjs')
    const transcript = await nativeSession(root, detail.runs[0].sessionId)
    assert.equal(detail.runs[0].state, 'finished', JSON.stringify(transcript.at(-1)?.data))
    const recording = new URL('../../../../snapshots/sdk/taskboard-native-executor/session.v4.jsonl', import.meta.url)
    const recorded = (await readFile(recording, 'utf8')).trim().split('\n').map(line => JSON.parse(line))
    assert.deepEqual(transcript, recorded.slice(0, recorded.findIndex(event => event.type === 'turn/end') + 1))
    assert.equal(detail.task.status, 'in_review')
    assert.equal(detail.reviews.length, 0)
    const { executor } = detail.runs[0].authorization
    assert.equal(executor, nativeExecutor)
    const codexUsage = { source: 'codex-thread-delta', inputTokens: 10, outputTokens: 1, totalTokens: 11 }
    if (executor === 'codex') {
      assert.deepEqual(detail.runs[0].nativeUsage, codexUsage)
      assert.equal(detail.runs[0].authorization.persistNativeThread, true)
      assert.ok(detail.runs[0].nativeCheckpoint.threadId)
      const { threadId, turnId } = detail.runs[0].nativeCheckpoint
      const sessions = join(root, 'codex', 'sessions')
      const rollouts = (await readdir(sessions, { recursive: true })).filter(path => path.endsWith(threadId + '.jsonl'))
      assert.equal(rollouts.length, 1)
      await cp(join(root, 'sessions', detail.runs[0].sessionId), join(root, 'sdk-before-continuation'), { recursive: true })
      const events = (await readFile(join(sessions, rollouts[0]), 'utf8')).trim().split('\n').map(line => JSON.parse(line))
      assert.ok(events.some(event => event.type === 'event_msg' && event.payload.type === 'task_complete' && event.payload.turn_id === turnId))
    } else {
      assert.equal(detail.runs[0].authorization.retainCodelyHistory, true)
      assert.equal(detail.runs[0].nativeUsage, undefined)
      assert.ok(detail.runs[0].codelyCheckpoint.sessionId)
      assert.match(detail.runs[0].codelyCheckpoint.digest, /^[0-9a-f]{64}$/)
    }
    await server.stop()
    server = await boot(true)
    const reopened = await server.rpc('detail', ids)
    assert.deepEqual(reopened.runs[0], detail.runs[0])
    const confirmation = await server.rpc('inspectProject', { projectId })
    const next = await createStartRequest(server.rpc, projectId, confirmation, 'Malformed native report')
    const { provider, model: modelName } = await server.rpc('executionRoute', { projectId })
    const request = { ...next, confirmedRoute: { provider, model: modelName }, nativeExecutor }
    await assert.rejects(server.rpc('startRun', { request: { ...request, nativeExecutor: 'codely', persistNativeThread: true } }), /retention requires Codex/)
    await assert.rejects(server.rpc('startRun', { request: { ...request, nativeExecutor: executor === 'codex' ? 'codely' : 'codex' } }), /unavailable/)
    await assert.rejects(server.rpc('startRun', { request: { ...request, mode: 'resume' } }), /native continuation requires/)
    const held = await createStartRequest(server.rpc, projectId, confirmation, 'Wait until the operator stops this run')
    const heldIds = { projectId, taskId: held.taskId }
    const active = await server.rpc('startRun', { request: { ...held, nativeExecutor, confirmedRoute: request.confirmedRoute } })
    await native.waitForHeldRequest()
    const receipt = await server.rpc('startRun', { request })
    const waiting = await server.rpc('detail', { projectId, taskId: next.taskId })
    assert.equal(waiting.runs[0].state, 'queued')
    await assert.rejects(server.rpc('startRun', { request: { ...request, nativeExecutor: undefined } }), /different input/)
    if (executor === 'codex') {
      await assert.rejects(server.rpc('startRun', { request: { ...request, persistNativeThread: true } }), /different input/)
    }
    const running = await server.rpc('detail', heldIds)
    await server.rpc('stopRun', { request: { ...heldIds, commandId: randomUUID(), expectedVersion: running.task.version, runId: active.runId, force: false } })
    await pollRun(server.rpc, projectId, held.taskId, run => run.state === 'interrupted')
    assert.deepEqual(await server.rpc('startRun', { request }), receipt)
    await pollRun(server.rpc, projectId, next.taskId, settled)
    const failed = await server.rpc('detail', { projectId, taskId: next.taskId })
    assert.equal(failed.runs[0].state, 'failed')
    assert.deepEqual(failed.runs[0].nativeActivity, {})
    assert.equal(failed.deliveries.length, 0)
    native.confirmRequests()
    assert.equal(modelRequests.length, 0)
    if (nativeExecutor === 'codely') {
      const overlay = JSON.parse(await readFile(native.overlay, 'utf8'))
      overlay[0].insert[0].config.cwd = root
      await writeFile(native.overlay, JSON.stringify(overlay))
      const redirected = await createStartRequest(server.rpc, projectId, confirmation, 'Refuse the ACP directory override')
      await server.rpc('startRun', { request: { ...redirected, nativeExecutor, confirmedRoute: request.confirmedRoute } })
      const rejected = await pollRun(server.rpc, projectId, redirected.taskId, settled)
      assert.equal(rejected.state, 'failed')
      const log = await nativeSession(root, rejected.sessionId)
      assert.match(log.at(-1).data.reason.error.message, /uses the Run workspace/)
      native.confirmRequests()
    }
    await writeFile(native.overlay, '[]\n')
    const missing = await createStartRequest(server.rpc, projectId, confirmation, 'Missing native adapter')
    await server.rpc('startRun', { request: { ...missing, nativeExecutor, confirmedRoute: request.confirmedRoute } })
    const unavailable = await pollRun(server.rpc, projectId, missing.taskId, settled)
    assert.equal(unavailable.state, 'failed')
    assert.equal(modelRequests.length, 0)
    const archive = await server.rpc('exportBackup', {})
    await server.stop()
    server = await boot(true, join(root, 'native-restored'))
    const tampered = JSON.parse(archive)
    delete tampered.payload.runs[0].codelyCheckpoint
    delete tampered.payload.runs[0].admission.authorization.retainCodelyHistory
    delete tampered.payload.runs[0].nativeCheckpoint
    delete tampered.payload.runs[0].nativeUsage
    delete tampered.payload.runs[0].admission.authorization.persistNativeThread
    tampered.payload.runs[0].admission.authorization.executor = executor === 'codex' ? 'codely' : 'codex'
    await assert.rejects(server.rpc('restoreBackup', { archive: encodeBackup(tampered) }), /inconsistent Run authorization/)
    await server.rpc('restoreBackup', { archive })
    const restored = await server.rpc('detail', ids)
    assert.equal(restored.task.status, 'in_review')
    assert.deepEqual(restored.runs[0].authorization, detail.runs[0].authorization)
    assert.deepEqual(restored.runs[0].codelyCheckpoint, detail.runs[0].codelyCheckpoint)
    assert.deepEqual(restored.runs[0].nativeCheckpoint, detail.runs[0].nativeCheckpoint)
    const continuation = { ...ids, previousRun: restored.runs[0].runId, expectedVersion: restored.task.version,
      mode: 'resume', confirmation, confirmedRoute: restored.runs[0].route, materials: [] }
    for (const selection of [{ nativeExecutor }, {}]) {
      await assert.rejects(server.rpc('startRun', { request: { ...continuation, ...selection, commandId: randomUUID() } }), /native continuation requires/)
    }
    assert.deepEqual(await server.rpc('detail', ids), restored)
    assert.equal(modelRequests.length, 0)
    native.confirmRequests()
    await writeFile(native.overlay, originalOverlay)
    const feedback = 'Recheck the retained conversation before delivering.'
    await returnAndStartNativeRun(server.url, server.cookie, executor === 'codex' ? 'Codex' : 'Codely', feedback)
    const resumed = await pollRun(server.rpc, projectId, task.id, row => row.runId !== restored.runs[0].runId && settled(row))
    assert.equal(resumed.state, 'finished', JSON.stringify(resumed))
    assert.equal(resumed.mode, 'resume')
    assert.equal(resumed.sessionId, restored.runs[0].sessionId)
    native.confirmContinuation(feedback)
    const transcriptAfterResume = await nativeSession(root, resumed.sessionId)
    assert.deepEqual(transcriptAfterResume, recorded)
    const continued = await server.rpc('detail', ids)
    assert.equal(continued.task.status, 'in_review')
    assert.equal(continued.deliveries.length, 2)
    assert.deepEqual(continued.reviews.map(row => [row.verdict, row.feedback]), [['return', feedback]])
    if (executor === 'codely') {
      assert.equal(resumed.authorization.retainCodelyHistory, true)
      assert.equal(resumed.nativeUsage, undefined)
      assert.notEqual(resumed.authorization.commandId, restored.runs[0].authorization.commandId)
      assert.equal(resumed.codelyCheckpoint.sessionId, restored.runs[0].codelyCheckpoint.sessionId)
      assert.notEqual(resumed.codelyCheckpoint.digest, restored.runs[0].codelyCheckpoint.digest)
      await server.stop()
      server = await boot(true, join(root, 'native-restored'))
      assert.deepEqual(await server.rpc('detail', ids), continued)
      await inspectNativeResubmission(server.url, server.cookie)
      const saved = JSON.parse(await server.rpc('exportBackup', {}))
      const copy = saved.payload.runs.find(row => row.admission.runId === resumed.runId)
      await server.stop()
      server = await boot(true, join(root, 'codely-history-negative'))
      copy.codelyCheckpoint = restored.runs[0].codelyCheckpoint
      await assert.rejects(server.rpc('restoreBackup', { archive: encodeBackup(saved) }), /advanced history in its original session/)
      copy.codelyCheckpoint = { ...resumed.codelyCheckpoint, digest: '0'.repeat(64) }
      await server.rpc('restoreBackup', { archive: encodeBackup(saved) })
      const delivery = continued.deliveries.at(-1)
      const returned = await server.rpc('reviewDelivery', { request: { ...ids, commandId: randomUUID(), expectedVersion: continued.task.version,
        deliveryId: delivery.id, deliveryVersion: delivery.version, revision: delivery.revision, snapshot: delivery.snapshot,
        verdict: 'return', waivers: [], feedback: 'Check the saved history.' } })
      const attempt = await server.rpc('startRun', { request: { ...continuation, previousRun: resumed.runId, commandId: randomUUID(),
        expectedVersion: returned.version, nativeExecutor: 'codely', retainCodelyHistory: true } })
      const rejected = await pollRun(server.rpc, projectId, task.id, row => row.runId === attempt.runId && settled(row))
      assert.equal(rejected.state, 'failed')
      assert.equal(rejected.codelyCheckpoint, undefined)
      assert.equal((await server.rpc('detail', ids)).deliveries.length, 2)
      native.confirmContinuation(feedback)
    } else {
      const returnDelivery = async (detail, feedback) => {
        const delivery = detail.deliveries.at(-1)
        return server.rpc('reviewDelivery', { request: { ...ids, commandId: randomUUID(), expectedVersion: detail.task.version,
          deliveryId: delivery.id, deliveryVersion: delivery.version, revision: delivery.revision,
          snapshot: delivery.snapshot, verdict: 'return', waivers: [], feedback } })
      }
      assert.deepEqual(restored.runs[0].nativeUsage, codexUsage)
      assert.deepEqual(resumed.nativeUsage, codexUsage)
      assert.equal(resumed.nativeCheckpoint.threadId, restored.runs[0].nativeCheckpoint.threadId)
      assert.notEqual(resumed.nativeCheckpoint.turnId, restored.runs[0].nativeCheckpoint.turnId)
      const returned = await returnDelivery(continued, 'Check again.')
      const ready = await server.rpc('exportBackup', {})
      const sessions = join(root, 'codex', 'sessions')
      const [rollout] = (await readdir(sessions, { recursive: true })).filter(path => path.endsWith(resumed.nativeCheckpoint.threadId + '.jsonl'))
      await rename(join(sessions, rollout), join(root, 'completed-codex-rollout'))
      const sdkFiles = join(root, 'sessions', resumed.sessionId)
      for (const scenario of ['missing', 'outdated']) {
        await server.stop()
        server = await boot(true, join(root, 'resume-' + scenario))
        const preceding = scenario === 'missing' ? resumed : restored.runs[0]
        const saved = scenario === 'missing' ? ready : archive
        if (scenario === 'missing') {
          const inconsistent = JSON.parse(ready)
          inconsistent.payload.runs.find(run => run.admission.runId === resumed.runId).nativeCheckpoint = restored.runs[0].nativeCheckpoint
          await assert.rejects(server.rpc('restoreBackup', { archive: encodeBackup(inconsistent) }), /new turn on its original thread/)
        }
        await server.rpc('restoreBackup', { archive: saved })
        let expectedVersion = returned.version
        if (scenario === 'outdated') {
          await rename(join(root, 'completed-codex-rollout'), join(sessions, rollout))
          expectedVersion = (await returnDelivery(restored, feedback)).version
          await assert.rejects(server.rpc('startRun', { request: { ...continuation, commandId: randomUUID(),
            expectedVersion, previousRun: preceding.runId, nativeExecutor: 'codex', persistNativeThread: true } }), /history has advanced/)
          await rename(sdkFiles, join(root, 'sdk-after-missing-history'))
          await cp(join(root, 'sdk-before-continuation'), sdkFiles, { recursive: true })
        }
        const attempt = await server.rpc('startRun', { request: { ...continuation, commandId: randomUUID(),
          expectedVersion, previousRun: preceding.runId, nativeExecutor: 'codex', persistNativeThread: true } })
        const rejected = await pollRun(server.rpc, projectId, task.id, row => row.runId === attempt.runId && settled(row))
        assert.equal(rejected.state, 'failed')
        assert.equal(rejected.nativeCheckpoint, undefined)
        const after = await server.rpc('detail', ids)
        assert.equal(after.deliveries.length, scenario === 'missing' ? continued.deliveries.length : restored.deliveries.length)
        native.confirmContinuation(feedback)
      }
    }
    console.log(JSON.stringify({ executor, ...(executor === 'codely' && { authorizedRuns: continued.runs.length,
      deliveries: continued.deliveries.length, humanDecisions: continued.reviews.map(row => row.verdict),
      restoredState: continued.task.status, sameNativeSession: true, advancedHistoryDigest: true, changedHistoryRejectedBeforeModel: true }),
      pendingHumanReview: true, invalidDeliveryRejected: true, stoppedAndContinuedQueue: true, missingAdapterRejected: true, restored: true, sdkModelRequests: 0 }))
  } else if (milestoneProbe) {
    const { verifyMilestonePlan } = await import('./taskboard-browser.mjs')
    let intermediate
    await verifyMilestonePlan(server.url, server.cookie, await realpath(projectRoot), async () => {
      intermediate = await server.rpc('exportBackup', {})
    })
    const [project] = await server.rpc('listProjects', {})
    const [task] = await server.rpc('listTasks', { projectId: project.id, includeArchived: false })
    const ids = { projectId: project.id, taskId: task.id }
    const before = await server.rpc('detail', ids)
    assert.equal(before.task.status, 'done')
    assert.deepEqual(before.reviews.map(review => review.verdict), ['return', 'accept', 'accept'])
    assert.equal(modelRequests.length, 9)
    const archive = await server.rpc('exportBackup', {})
    await server.stop()
    server = await boot(true)
    assert.deepEqual(await server.rpc('detail', ids), before)
    await server.stop()
    server = await boot(true, join(root, 'milestone-restored'))
    const tampered = JSON.parse(archive)
    const first = tampered.payload.runs.find(run => run.admission.runId === before.runs[0].runId)
    first.input.milestone = 2
    first.input.acceptance = ['Publish notes', 'Synchronize the details']
    const firstDelivery = tampered.payload.deliveries.find(delivery => delivery.runId === first.admission.runId)
    firstDelivery.verification = first.input.acceptance.map(criterion => ({ ...firstDelivery.verification[0], criterion }))
    await assert.rejects(server.rpc('restoreBackup', { archive: encodeBackup(tampered) }), /backup has inconsistent Run authorization/)
    const premature = JSON.parse(intermediate)
    premature.payload.tasks[0].task.status = 'done'
    await assert.rejects(server.rpc('restoreBackup', { archive: encodeBackup(premature) }), /milestone acceptance/)
    await server.rpc('restoreBackup', { archive })
    assert.deepEqual(await server.rpc('detail', ids), { ...before, runs: before.runs.map(run => ({ ...run, sessionNotIncluded: true })) })
    const stages = []
    for (const { runId } of before.runs) {
      const spec = await server.rpc('runTaskSpec', { ...ids, runId })
      assert.equal(spec.planRevision, 1)
      stages.push(spec.input.milestone)
    }
    const handoff = JSON.parse(await server.rpc('exportHandoff', { projectId: ids.projectId }))
    assert.deepEqual(handoff.runs.map(run => run.planRevision), [1, 1, 1])
    assert.deepEqual(stages, [1, 1, 2])
    await server.rpc('reopenTask', { request: { ...ids, commandId: randomUUID(), expectedVersion: before.task.version } })
    assert.equal((await server.rpc('detail', ids)).nextMilestone, 1)
    await server.stop()
    server = await boot(true, join(root, 'intermediate-restored'))
    await server.rpc('restoreBackup', { archive: intermediate })
    const pending = await server.rpc('detail', ids)
    assert.equal(pending.nextMilestone, 2)
    assert.equal(pending.task.status, 'todo')
    const { title, description, priority, acceptance, labels, workflow } = pending.task
    await server.rpc('editTask', { request: { ...ids, expectedVersion: pending.task.version, commandId: randomUUID(),
      requirements: { title, priority, acceptance, labels, workflow, description: description + ' and cover the revised plan' } } })
    assert.equal((await server.rpc('detail', ids)).nextMilestone, 1)
    console.log(JSON.stringify({ stages, decisions: before.reviews.map(review => review.verdict), restored: true, planRevision: 1 }))
  } else if (projectMemoryProbe) {
    console.log(JSON.stringify(await verifyProjectMemory()))
  } else if (runContextProbe) {
    console.log(JSON.stringify(await verifyRunContext()))
  } else if (browserProbe || browserRunProbe) {
    const { verifyTaskboardPage, verifyTaskboardRunPage } = await import('./taskboard-browser.mjs')
    const directory = await realpath(projectRoot)
    const result = browserRunProbe
      ? await verifyTaskboardRunPage(server.url, server.cookie, directory, noModelReview, coverageReviewProbe, customScript,
        async (projectId, taskId) => (await server.rpc('detail', { projectId, taskId })).runs.at(-1))
      : await verifyTaskboardPage(server.url, server.cookie, directory)
    if (browserRunProbe) {
      await verifyRestoredScriptCheck()
      if (coverageReviewProbe) await verifyUnconfirmedReviewRecovery()
      assert.equal(modelRequests.length, reviewedRepair ? 11 : 6, 'all executor requests belong to explicitly started Runs')
    }
    console.log(JSON.stringify(reviewedRepair ? { returned: true, explicitRepairRuns: 1, buildExitCode: 0, operatorAccepted: true } : result))
  } else {
  const projectId = randomUUID(), taskId = randomUUID()
  await server.rpc('createProject', { request: { commandId: randomUUID(), expectedVersion: 0, project: { id: projectId, title: 'SDK review', root: projectRoot, ...(deliveryProbe && { checkTrackedDiff: true }), ...(scriptScope && { projectScript: 'test' }) } } })
  const inspected = await server.rpc('inspectProject', { projectId })
  assert.equal(inspected.directory, await realpath(projectRoot))
  assert.equal(inspected.repository, parallel || resume || deliveryProbe ? inspected.directory : null)
  if (process.argv.includes('--activity-cursor')) {
    console.log(JSON.stringify(await verifyActivityCursor(projectId, inspected)))
  } else if (parallel) {
    console.log(JSON.stringify(parallelCrash ? await verifyParallelCrash(projectId) : await verifyParallel(projectId, inspected)))
  } else if (process.argv.includes('--browser-reconnect')) {
    const { verifyTaskboardReconnect } = await import('./taskboard-browser.mjs')
    const title = 'Keep this task selected'
    const start = await createStartRequest(server.rpc, projectId, inspected, 'Read the persisted activity', title)
    let expectedVersion = start.expectedVersion
    const comment = async (text, replay = false) => {
      const request = { projectId, taskId: start.taskId, commandId: randomUUID(), expectedVersion, text }
      const receipt = await server.rpc('comment', { request })
      if (replay) assert.deepEqual(await server.rpc('comment', { request }), receipt)
      expectedVersion = receipt.version
    }
    console.log(JSON.stringify(await verifyTaskboardReconnect(server.url, server.cookie, title, comment)))
  } else if (hostCrash) {
    console.log(JSON.stringify(await verifyHostCrash(projectId, inspected)))
  } else if (hostCrashBeforeReceipt) {
    console.log(JSON.stringify(await verifyHostCrashBeforeReceipt(projectId, inspected)))
  } else if (windowsJobCrash) {
    console.log(JSON.stringify(await verifyWindowsJobCrash(projectId, inspected)))
  } else if (liveTurnOwnership) {
    const start = await createStartRequest(server.rpc, projectId, inspected, runTurnGoal)
    const { runId } = await server.rpc('startRun', { request: start })
    const run = await pollRun(server.rpc, projectId, start.taskId, row => row.runId === runId && ['finished', 'failed', 'interrupted'].includes(row.state))
    assert.equal(run.state, 'failed')
    assert.deepEqual(run.sdkFailure, { code: 'INVALID_REQUEST', status: 400 })
    assert.ok(run.receipt)
    assert.equal(modelRequests.length, 2)
    const latestUsers = modelRequests.map(body => JSON.stringify(JSON.parse(body).messages.at(-1)))
    assert.ok(latestUsers[0].includes(earlierTurnGoal))
    assert.ok(latestUsers[1].includes(runTurnGoal))
    console.log(JSON.stringify({ earlierTurnIgnored: true, sdkFailure: run.sdkFailure, modelRequests: modelRequests.length }))
  } else if (perfProbe) {
    const result = await measureBoard(projectId)
    assert.equal(modelRequests.length, 0)
    console.log(JSON.stringify(result))
  } else if (failedRetryProbe) {
    console.log(JSON.stringify(await verifyFailedRetry(server.rpc, projectId, inspected)))
  } else if (process.argv.includes('--team')) {
    console.log(JSON.stringify(await verifyTeam(projectId)))
  } else if (sdkPatchChange) {
    console.log(JSON.stringify(await verifySdkPatchChange(projectId, inspected)))
  } else if (openaiDeployment) {
    const route = await server.rpc('executionRoute', { projectId })
    assert.deepEqual(route, { state: 'configured', provider: 'openai', model: 'gpt-5.4-mini' })
    const result = await verifyFailedRetry(server.rpc, projectId, inspected)
    const titles = ['Check the invoice totals', 'Summarize the refund reasons']
    const { queueOpenaiTasks } = await import('./taskboard-browser.mjs')
    await queueOpenaiTasks(server.url, server.cookie, titles)
    const tasks = await server.rpc('listTasks', { projectId, includeArchived: false })
    const sessions = new Set()
    for (const [index, title] of titles.entries()) {
      const task = tasks.find(row => row.title === title)
      assert.ok(task)
      const run = await pollRun(server.rpc, projectId, task.id, row => row.state === 'finished')
      assert.equal(run.previousRun, null)
      assert.equal(run.authorization.routeSelection, 'operator-confirmed')
      sessions.add(run.sessionId)
      const spec = await server.rpc('runTaskSpec', { projectId, taskId: task.id, runId: run.runId })
      assert.ok(!JSON.stringify(spec).includes(openaiFixtureCredential), 'TaskSpec contains the deployment credential')
      const body = modelRequests[result.modelRequests + index]
      assert.ok(body.includes(title) && titles.every(other => other === title || !body.includes(other)), 'unexpected Task context')
      assert.ok(!body.includes(openaiFixtureCredential), 'credential present in model input')
    }
    assert.equal(sessions.size, titles.length)
    const archive = await server.rpc('exportBackup', {})
    assert.ok(!archive.includes(openaiFixtureCredential), 'backup contains the deployment credential')
    for (const observed of openaiRequests) assert.deepEqual(observed, { path: '/v1/responses', model: route.model, fixtureCredential: true })
    assert.equal(openaiRequests.length, result.modelRequests + titles.length)
    console.log(JSON.stringify({ ...result, modelRequests: openaiRequests.length, provider: route.provider, model: route.model,
      endpoint: '/v1/responses', independentBrowserTasks: titles.length, independentSessions: sessions.size,
      sharedCredentialVerified: true, credentialAbsentFromSpecsAndBackup: true }))
  } else if (deploymentProbe) {
    console.log(JSON.stringify(await verifyDeployment(projectId)))
  } else if (macosScope) {
    console.log(JSON.stringify(await verifyMacosScope(server.rpc, projectId, inspected)))
  } else if (interactionProbe) {
    console.log(JSON.stringify(await verifyInteractions(server.rpc, projectId, inspected)))
  } else if (disconnectProbe) {
    console.log(JSON.stringify(await verifyDisconnect(server.rpc, projectId, inspected)))
  } else if (taskBudgetProbe) {
    console.log(JSON.stringify(await verifyTaskBudget(projectId, inspected)))
  } else if (taskToolsProbe) {
    console.log(JSON.stringify(await verifyTaskTools(server.rpc, projectId, inspected)))
  } else if (backupProbe) {
    console.log(JSON.stringify(await verifyBackup(projectId, inspected)))
  } else if (deliveryProbe) {
    console.log(JSON.stringify(await verifyDelivery(server.rpc, projectId, inspected)))
  } else if (resume) {
    console.log(JSON.stringify(await verifyResume((method, args) => server.rpc(method, args), projectId, inspected, modelRequests)))
  } else if (denied) {
    const request = await createStartRequest(server.rpc, projectId, inspected, 'Permission must activate before input')
    await server.rpc('startRun', { request })
    const leaseRetained = process.platform !== 'win32'
    const rejected = await pollRun(server.rpc, projectId, request.taskId, run => leaseRetained ? run.launchFailure !== null : run.state === 'failed')
    assert.equal(leaseRetained ? rejected.launchFailure : rejected.endReason, 'SDK permission handshake')
    assert.equal(rejected.connection, leaseRetained ? 'suspect' : 'disconnected')
    if (!leaseRetained) assert.equal(rejected.exitSource, 'persisted SDK Windows Job Object')
    assert.equal(rejected.inputAttemptedAt, null)
    assert.equal(rejected.receipt, null)
    assert.equal(modelRequests.length, 0)
    assert.deepEqual(await server.rpc('startRun', { request }), { commandId: request.commandId, runId: request.commandId, version: 3, revision: 1 })
    console.log(JSON.stringify({ permissionBlockedInput: true, modelRequests: 0, leaseRetained }))
  } else if (dispatch) {
    const movedProject = randomUUID()
    const directory = join(root, 'before-move')
    await mkdir(directory)
    await server.rpc('createProject', { request: { commandId: randomUUID(), expectedVersion: 0, project: { id: movedProject, title: 'Changed directory', root: directory } } })
    const chosen = await server.rpc('inspectProject', { projectId: movedProject })
    const doomed = await createStartRequest(server.rpc, movedProject, chosen, 'Reject the moved directory')
    await server.rpc('startRun', { request: doomed })
    await server.stop()
    server = undefined
    await rename(directory, join(root, 'after-move'))
    await once(model.listen(0, '127.0.0.1'), 'listening')
    await writeExecutionPatch(`http://127.0.0.1:${model.address().port}`, sdkPatches, lostReceipt ? undefined : 'taskboard-receipt-write-fault')
    server = await boot(true)
    const rejected = await pollRun(server.rpc, movedProject, doomed.taskId, run => run.state === 'failed')
    assert.equal(rejected.inputAttemptedAt, null)
    assert.equal(rejected.receipt, null)
    assert.equal(modelRequests.length, 0)
    console.log(JSON.stringify({ ...await verifyDispatch(server.rpc, projectId, inspected, modelRequests), changedDirectorySkipped: true }))
  } else {
    const request = { commandId: randomUUID(), projectId, taskId, expectedVersion: 0,
      requirements: { title: 'Verify history', description: 'Keep revisions', acceptance: ['Review earlier versions'], priority: 'normal', labels: [] } }
    const created = await server.rpc('createTask', { request })
    assert.equal(created.version, 1)
    await server.rpc('editTask', { request: { ...request, commandId: randomUUID(), expectedVersion: 1, requirements: { ...request.requirements, description: 'New requirements' } } })
    await server.rpc('comment', { request: { commandId: randomUUID(), projectId, taskId, expectedVersion: 2, text: 'Operator comment' } })
    const before = await server.rpc('detail', { projectId, taskId })
    await assert.rejects(server.rpc('recheckRunStop', { projectId, taskId, runId: randomUUID() }), /unknown stop target/)
    assert.equal(before.activity.length, 3)
    assert.equal(before.revisions.length, 2)
    const queueTaskId = randomUUID()
    const command = expectedVersion => ({ projectId, taskId: queueTaskId, expectedVersion, commandId: randomUUID() })
    await server.rpc('createTask', { request: { ...command(0), requirements: request.requirements } })
    await server.rpc('planTask', { request: command(1) })
    const route = await server.rpc('executionRoute', { projectId })
    const confirmedRoute = { provider: route.provider, model: route.model }
    const startRun = { ...command(2), previousRun: null, confirmation: inspected, materials: [], confirmedRoute }
    for (const stale of [{ ...confirmedRoute, model: 'previous-model' }, { ...confirmedRoute, provider: 'previous-provider' }]) {
      await assert.rejects(server.rpc('startRun', { request: { ...startRun, confirmedRoute: stale } }), /provider or model changed/)
    }
    const unchanged = await server.rpc('detail', { projectId, taskId: queueTaskId })
    assert.equal(unchanged.task.version, 2)
    assert.deepEqual(unchanged.runs, [])
    const [first, duplicate] = await Promise.all([
      server.rpc('startRun', { request: startRun }), server.rpc('startRun', { request: startRun }),
    ])
    assert.deepEqual(duplicate, first)
    await assert.rejects(server.rpc('startRun', { request: { ...startRun, materials: [{ reference: 'new', text: 'changed' }] } }), /command identity reused/)
    const cancel = { ...command(first.version), runId: first.runId }
    const canceled = await server.rpc('cancelQueuedRun', { request: cancel })
    assert.deepEqual(await server.rpc('cancelQueuedRun', { request: cancel }), canceled)
    const enqueue = { ...startRun, ...command(canceled.version), materials: [{ reference: 'chosen', text: 'confirmed' }] }
    const queued = await server.rpc('startRun', { request: enqueue })
    await server.stop()
    server = undefined
    assert.ok((await stat(database)).size > 0)
    server = await boot()
    assert.deepEqual(await server.rpc('startRun', { request: enqueue }), queued)
    await assert.rejects(server.rpc('startRun', { request: { ...enqueue, ...command(queued.version) } }), /execution configuration is unavailable/)
    assert.deepEqual(await server.rpc('detail', { projectId, taskId }), before)
    assert.deepEqual(await server.rpc('createTask', { request }), created)
    assert.equal((await server.rpc('listTasks', { projectId, includeArchived: false })).length, 2)
    const { runs } = await server.rpc('detail', { projectId, taskId: queueTaskId })
    assert.deepEqual(runs.map(({ runId, state, inputAttemptedAt, receipt }) => ({ runId, state, inputAttemptedAt, receipt })), [
      { runId: first.runId, state: 'canceled', inputAttemptedAt: null, receipt: null },
      { runId: queued.runId, state: 'queued', inputAttemptedAt: null, receipt: null },
    ])
    assert.deepEqual(runs.map(run => run.route), [confirmedRoute, confirmedRoute])
    const exported = JSON.parse(await server.rpc('exportHandoff', { projectId }))
    assert.deepEqual(exported.runs.map(run => run.route), [confirmedRoute, confirmedRoute])
    assert.deepEqual(runs[1].materialReferences, ['chosen'])
    const last = await server.rpc('cancelQueuedRun', { request: { ...command(queued.version), runId: queued.runId } })
    await server.stop()
    server = undefined
    await writeExecutionPatch(undefined)
    const replacement = JSON.parse(await readFile(executionPatch, 'utf8'))
    replacement[0].config.execution.model = 'replacement-model'
    await writeFile(executionPatch, JSON.stringify(replacement))
    server = await boot(true)
    const fresh = { ...startRun, ...command(last.version) }
    await assert.rejects(server.rpc('startRun', { request: fresh }), /provider or model changed/)
    assert.deepEqual(await server.rpc('startRun', { request: enqueue }), queued)
    const { provider, model } = await server.rpc('executionRoute', { projectId })
    assert.equal(model, 'replacement-model')
    await server.rpc('startRun', { request: { ...fresh, confirmedRoute: { provider, model } } })
    const switched = await server.rpc('detail', { projectId, taskId: queueTaskId })
    assert.deepEqual(switched.runs.map(run => run.route), [confirmedRoute, confirmedRoute, { provider, model }])
    console.log(JSON.stringify({ webProfile: true, browserSession: true, sqliteFile: true, restoredVersion: before.task.version,
      revisions: before.revisions.length, activity: before.activity.length, originalReceiptReplayed: true, queueHistoryRestored: true }, null, 2))
  }
  }
} finally {
  successorReply?.resolve()
  dispatchRelease.resolve()
  try { await server?.stop() } finally {
    await Promise.all([native?.close(), nextNative?.close()])
    if (model.listening) { model.closeAllConnections(); await new Promise(resolve => model.close(resolve)) }
    if (!prDelivery && !addReceipt) await rm(root, { recursive: true, force: true })
  }
}
