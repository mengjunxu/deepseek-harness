// @vitest-environment jsdom
import { Context } from '@deepseek-ai/cordis'
import { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import type { ProjectId, TaskId, TaskRunId, TaskRunUsage } from '@deepseek-ai/dsh-api-taskboard-controller/types'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import { RunUsageDialog, type RunUsageReader } from '../src/client/RunUsageDialog.tsx'
import { en } from '../src/client/locales.ts'

afterEach(cleanup)

type Observed = Extract<TaskRunUsage, { status: 'observed' }>
const cursor = 42 as NonNullable<Observed['nextBefore']>
const empty: Observed = { status: 'observed', records: [], nextBefore: null }
const unavailable: TaskRunUsage = { status: 'unavailable' }

function setup(read: RunUsageReader) {
  const ctx = new Context()
  onTestFinished(async () => { await ctx.fiber.dispose() })
  const locale = new LocaleRuntime(ctx)
  locale.register('taskboard', 'en', en)
  const props = {
    projectId: 'project' as ProjectId,
    taskId: 'task' as TaskId,
    runId: 'run' as TaskRunId,
    t: locale.bind('taskboard'),
    close: vi.fn(),
    read,
  }
  return { props, view: render(<RunUsageDialog {...props} />) }
}

it('pages through known and unknown request counts and returns to the latest page', async () => {
  const first: Observed = {
    status: 'observed', nextBefore: cursor,
    records: [{ seq: cursor, provider: 'deepseek', model: 'model-a', usageSource: 'api_metered', outcome: 'completed',
      usage: { kind: 'adapter-reported', tokens: { inputTokens: 6, outputTokens: 2, measurement: 'provider-reported' } } }],
  }
  const older: Observed = {
    status: 'observed', nextBefore: null,
    records: [
      { seq: 41 as typeof cursor, provider: 'local', model: 'model-b', usageSource: 'local', outcome: 'aborted',
        usage: { kind: 'adapter-reported', tokens: { inputTokens: 4, outputTokens: 0 } } },
      { seq: 40 as typeof cursor, provider: 'local', model: 'model-c', usageSource: 'local', outcome: 'error', usage: { kind: 'unknown' } },
    ],
  }
  const read = vi.fn<RunUsageReader>().mockResolvedValue(first).mockResolvedValueOnce(first).mockResolvedValueOnce(older)
  const { props } = setup(read)
  expect(screen.getByRole('status').textContent).toBe('Loading')
  await screen.findByText('6 input · 2 output · Provider-reported')
  fireEvent.click(screen.getByRole('button', { name: 'Earlier requests' }))
  await screen.findByText('4 input · 0 output · Measurement unknown')
  expect(screen.getByText('Unknown', { exact: true })).toBeTruthy()
  expect(read).toHaveBeenLastCalledWith(props.projectId, props.taskId, props.runId, cursor)
  fireEvent.click(screen.getByRole('button', { name: 'Latest requests' }))
  await screen.findByText('6 input · 2 output · Provider-reported')
  expect(read).toHaveBeenLastCalledWith(props.projectId, props.taskId, props.runId, null)
})

it('offers a retry for unavailable usage and distinguishes a verified empty page', async () => {
  const read = vi.fn<RunUsageReader>().mockRejectedValueOnce(new Error('connection closed'))
    .mockResolvedValueOnce(unavailable).mockResolvedValueOnce(empty)
  setup(read)
  const failure = 'Could not verify request usage for this run.'
  await screen.findByText(failure)
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
  await screen.findByText(failure)
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
  await screen.findByText('No request records were found for this run.')
})

it('ignores both obsolete success and failure after the reader changes', async () => {
  const success = Promise.withResolvers<TaskRunUsage>()
  const failure = Promise.withResolvers<TaskRunUsage>()
  const { props, view } = setup(() => success.promise)
  view.rerender(<RunUsageDialog {...props} read={() => failure.promise} />)
  view.rerender(<RunUsageDialog {...props} read={() => Promise.resolve(empty)} />)
  await act(async () => {
    success.resolve(unavailable)
    failure.reject(new Error('old request failed'))
  })
  await screen.findByText('No request records were found for this run.')
  expect(screen.queryByRole('alert')).toBeNull()
})
