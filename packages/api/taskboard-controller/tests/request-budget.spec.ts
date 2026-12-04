/** Launch previews inspect trusted SDK layers without evaluating expressions or creating a budget database. */
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, onTestFinished } from 'vitest'
import { brandString } from '@deepseek-ai/dsh-brand'
import type { ProjectId, TaskId } from '../src/types.ts'
import { inspectRequestBudget, taskBudgetId } from '../src/request-budget.ts'

it('reads task-specific caps from the effective route and distinguishes unresolved configurations', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-sdk-budget-view-'))
  onTestFinished(() => rm(root, { recursive: true, force: true }))
  const overlay = join(root, 'budget.json')
  const id = taskBudgetId(brandString<ProjectId>('project'), brandString<TaskId>('task'))
  expect(id).toBe('taskboard/project/task')
  const route = { provider: 'p', model: 'm', sessionRoot: root, patches: [overlay] }
  const rule = { id, maxRequests: 0, usageSource: 'local', routes: [{ provider: 'p', models: ['m'] }] }
  const policy = { name: '@deepseek-ai/dsh-request-budget-policy', id: 'budget', config: { budgets: [rule] } }
  const storage = { name: '@deepseek-ai/dsh-storage-sqlite', id: 'sqlite', config: { path: join(root, 'unused.db') } }
  const backend = { id: 'storage-domain', config: { backend: 'sqlite' } }
  async function inspect(rows: object[], routing: object = backend) {
    await writeFile(overlay, JSON.stringify([routing, { insert: rows }]))
    return inspectRequestBudget(route, id)
  }
  expect(await inspect([policy, storage])).toEqual({ limit: 0, used: 0 })
  expect(await inspectRequestBudget({ ...route, model: 'other' }, id)).toBeNull()
  expect(await inspectRequestBudget(route, 'other')).toBeNull()
  expect(await inspect([{ ...policy, disabled: true }])).toBeNull()
  expect(await inspect([policy, storage], { id: 'storage-domain', config: { backend: 'json' } })).toBe('unavailable')
  await expect(inspect([policy, { ...policy, id: 'other' }])).rejects.toThrow('runtime configuration')
  await expect(inspect([policy, { ...storage, config: { path: './relative.db' } }])).rejects.toThrow()
  expect(await inspect([{ id: 'empty', name: policy.name }])).toBeNull()
  const withId = (source: string) => ({ ...policy, config: { budgets: [{ ...rule, id: { __jsExpr: source } }] } })
  expect(await inspect([withId('process.env.DSH_TASKBOARD_REQUEST_BUDGET_ID'), storage])).toEqual({ limit: 0, used: 0 })
  await expect(inspect([withId('arbitraryExpression()'), storage])).rejects.toThrow('configuration expression')
  expect(await inspect([{ id: 'nested', group: true, name: 'group' }])).toBe('unavailable')
  expect(await inspect([{ id: 'include', name: 'cordis:include' }])).toBe('unavailable')

  const profile = join(root, 'profiles', 'sdk')
  await mkdir(profile, { recursive: true })
  await writeFile(join(profile, 'package.json'), JSON.stringify({ dsh: { profile: { bundles: ['missing-test-bundle'] } } }))
  expect(await inspectRequestBudget(route, id, root)).toBe('unavailable')
  await writeFile(join(profile, 'package.json'), JSON.stringify({ dsh: { profile: { bundles: [] } } }))
  const domain = { ...backend, name: '@deepseek-ai/dsh-storage-domain' }
  await writeFile(join(root, 'cordis.patch.yml'), JSON.stringify([{ insert: [policy, storage, domain] }]))
  expect(await inspectRequestBudget({ provider: 'p', model: 'm', sessionRoot: root }, id, root)).toEqual({ limit: 0, used: 0 })
})
