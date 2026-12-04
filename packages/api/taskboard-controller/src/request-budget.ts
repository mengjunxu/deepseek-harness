/** Read the deployment's task-scoped SDK allowance without starting plugins or reserving a request. */
import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { isAbsolute, join } from 'node:path'
import { composeEntries, loadOptionalPatches, loadOverlayPatches, loadProfileDirectory,
  PROFILE_PATCH_FILENAME, resolveProfileDir } from '@deepseek-ai/dsh-app-boot'
import { Config as BudgetConfig, budgetDomain, chargedRequestCount, findRule, type Options as BudgetOptions } from '@deepseek-ai/dsh-request-budget-policy'
import { readSqliteRecord } from '@deepseek-ai/dsh-storage-sqlite'
import { z } from 'zod'
import type { ProjectId, TaskBudgetView, TaskId } from './types.ts'

/**
 * Identify the shared request receipts used by successive SDK Sessions for this task.
 * @param projectId - owning project.
 * @param taskId - project-scoped task.
 * @returns the policy identity passed to the SDK deployment.
 */
export function taskBudgetId(projectId: ProjectId, taskId: TaskId): string {
  return `taskboard/${projectId}/${taskId}`
}

const nestedLoaders = new Set(['cordis:group', '@deepseek-ai/cordis-plugin-group', 'cordis:include', '@deepseek-ai/cordis-plugin-include'])
const storageRoute = z.object({ backend: z.string(), routes: z.record(z.string(), z.string()).optional() })
const sqlitePath = z.object({ path: z.string().refine(isAbsolute) })
const taskIdentity = z.object({ __jsExpr: z.literal('process.env.DSH_TASKBOARD_REQUEST_BUDGET_ID') }).strict()

/**
 * Inspect the composed SDK profile and one persisted record for the selected route.
 * @param route - configured model, provider and SDK overlays in launch order.
 * @param id - expected task-scoped budget identity.
 * @param resumeHome - existing SDK home for continuation; fresh profiles use the shipped SDK template.
 * @returns total charged attempts and the shared cap, null for no task rule, or unavailable for opaque configuration.
 */
export async function inspectRequestBudget(route: { provider: string; model: string; sessionRoot: string; patches?: readonly string[] },
  id: string, resumeHome?: string): Promise<TaskBudgetView['sdkRequests']> {
  const anchor = createRequire(import.meta.resolve('@deepseek-ai/dsh-sdk-client')).resolve('@deepseek-ai/dsh/package.json')
  const dir = resolveProfileDir('sdk', resumeHome ?? join(route.sessionRoot, randomUUID()))
  const profile = loadProfileDirectory('dsh', dir, anchor,
    resumeHome ? {} : { initialTemplate: 'sdk', userLayer: false })
  if (profile.skippedBundles.length) return 'unavailable'
  const homePatch = resumeHome ? loadOptionalPatches('dsh', join(resumeHome, PROFILE_PATCH_FILENAME)) : undefined
  const entries = composeEntries([...profile.layers.map(layer => layer.patches), profile.patches,
    homePatch ?? [], ...(route.patches ?? []).map(path => loadOverlayPatches('dsh', path))])
  if (entries.some(entry => entry.disabled !== true && (entry.group || nestedLoaders.has(entry.name)))) return 'unavailable'
  function plugin(name: string) {
    const selected = entries.filter(entry => entry.name === name && entry.disabled !== true)
    if (selected.length > 1 || selected.some(entry => entry.disabled || entry.isolate || entry.intercept)) {
      throw new Error('SDK budget depends on runtime configuration')
    }
    return selected[0]
  }
  const policy = plugin('@deepseek-ai/dsh-request-budget-policy')
  if (!policy) return null
  // Only the documented task-identity expression is determined by Run dispatch before SDK startup.
  const raw = JSON.stringify(policy.config ?? {}, (_key, value: unknown) => {
    if (typeof value !== 'object' || value === null || !('__jsExpr' in value)) return value
    if (taskIdentity.safeParse(value).success) return id
    throw new Error('SDK budget depends on a configuration expression')
  })
  const rule = findRule(BudgetConfig(JSON.parse(raw) as BudgetOptions).budgets.get(), route.provider, route.model)
  if (!rule || rule.id !== id) return null
  const storage = storageRoute.parse(plugin('@deepseek-ai/dsh-storage-domain')?.config)
  if ((storage.routes?.request_budget ?? storage.backend) !== 'sqlite') return 'unavailable'
  const { path } = sqlitePath.parse(plugin('@deepseek-ai/dsh-storage-sqlite')?.config)
  const stored = await readSqliteRecord(path, budgetDomain, 'budgets', id)
  return { limit: rule.maxRequests, used: chargedRequestCount(rule, stored) }
}
