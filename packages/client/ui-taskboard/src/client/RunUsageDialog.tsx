/** On-demand request usage for the selected SDK Run. */
import { useEffect, useState } from 'react'
import clsx from 'clsx'
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import type { ProjectId, TaskId, TaskRunId, TaskRunUsage } from '@deepseek-ai/dsh-api-taskboard-controller/types'
import css from './TaskboardPage.module.css'

type Cursor = Extract<TaskRunUsage, { status: 'observed' }>['nextBefore']

/** Read one page of settled requests for a selected Run. */
export type RunUsageReader = (projectId: ProjectId, taskId: TaskId, runId: TaskRunId, before: Cursor) => Promise<TaskRunUsage>

/**
 * Inspect metadata from the Run's original Session without opening or exposing its conversation.
 * @param props - selected Run, authenticated reader and localized controls.
 * @returns the usage dialog.
 */
export function RunUsageDialog({ projectId, taskId, runId, read, t, close }: {
  projectId: ProjectId
  taskId: TaskId
  runId: TaskRunId
  read: RunUsageReader
  t: PropsLocale<'taskboard'>['t']
  close: () => void
}) {
  const [before, setBefore] = useState<Cursor>(null)
  const [attempt, setAttempt] = useState(0)
  const [usage, setUsage] = useState<TaskRunUsage>()
  useEffect(() => {
    let current = true
    void read(projectId, taskId, runId, before).then((value) => {
      if (current) setUsage(value)
    }, () => { if (current) setUsage({ status: 'unavailable' }) })
    return () => { current = false }
  }, [projectId, taskId, runId, read, before, attempt])

  function move(cursor: Cursor) {
    setUsage(undefined)
    setBefore(cursor)
  }

  return <Modal open title={t('runUsage')} closeLabel={t('close')} onClose={close}
    className={clsx(css.reviewModal)} contentClassName={clsx(css.reviewContent)}>
    <div className={css.section}>
      <p className={css.muted}>{t('runUsageScope')}</p>
      {usage === undefined && <p role="status">{t('loading')}</p>}
      {usage?.status === 'unavailable' && <div role="alert">{t('runUsageUnavailable')}
        <Button variant="ghost" size="sm" onClick={() => {
          setUsage(undefined)
          setAttempt(value => value + 1)
        }}>{t('retry')}</Button>
      </div>}
      {usage?.status === 'observed' && <>
        {usage.records.length === 0 && <p role="status">{t('runUsageEmpty')}</p>}
        {usage.records.map(record => <div className={css.section} key={record.seq}>
          <div><code>#{record.seq}</code> · {record.provider} · {record.model} · {t(`runUsage.${record.outcome}`)}</div>
          <dl className={css.facts}>
            <dt>{t('runUsageSource')}</dt><dd>{t(`usageSource.${record.usageSource}`)}</dd>
            <dt>{t('runUsageTokens')}</dt>
            <dd>{record.usage.kind === 'unknown' ? t('runUsageUnknown') : t('runUsageTokenCounts', {
              input: record.usage.tokens.inputTokens,
              output: record.usage.tokens.outputTokens,
              measurement: t(`measurement.${record.usage.tokens.measurement ?? 'unknown'}`),
            })}</dd>
          </dl>
        </div>)}
        <div className={css.controls}>
          {before !== null && <Button variant="ghost" size="sm" onClick={() => { move(null) }}>{t('latestRunUsage')}</Button>}
          {usage.nextBefore !== null && <Button variant="outline" size="sm" onClick={() => {
            move(usage.nextBefore)
          }}>{t('earlierRunUsage')}</Button>}
        </div>
      </>}
    </div>
  </Modal>
}
