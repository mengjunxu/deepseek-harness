/** Run launch confirmations and the selected task’s execution history. */
import { projectScriptLabel } from './project-script.ts'
import { Fragment, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { Button, Checkbox, Modal, Pill, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import type {
  DeliveryArtifactReference, DeliveryId, NativeTaskExecutor, ProjectId, TaskboardExecutionRoute, TaskboardSdkRoute,
  RunInputEvidence, TaskBudgetView, TaskDeliveryDetail, TaskDetail, TaskId,
  TaskRunCheckpoint, TaskRunAuthorization, TaskRunId, RunTaskSpec, TaskRunSummary, TaskboardProjectMemory,
  TaskRunInputPreview, TaskRunInputSnapshot, TaskRunPreviewRequest, TaskStartCommand, TaskView, WorkspaceInspection,
} from '@deepseek-ai/dsh-api-taskboard-controller/types'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import css from './TaskboardPage.module.css'
import { WorkflowDetails } from './WorkflowDetails.tsx'
import { RunUsageDialog, type RunUsageReader } from './RunUsageDialog.tsx'

type Translate = PropsLocale<'taskboard'>['t']
type WorkspaceMode = 'original' | 'isolated' | 'resume'

function routeLabel(route: TaskboardSdkRoute, executor: 'dsh-sdk' | NativeTaskExecutor | undefined, t: Translate): string {
  const sdk = `${route.provider} · ${route.model}`
  return executor && executor !== 'dsh-sdk' ? `${t(executor)} (${t('sdkExecutor')} · ${sdk})` : sdk
}

/** Browser actions over the deployed Taskboard run controller. */
export interface RunActions {
  runUsage: RunUsageReader
  taskBudgets: (projectId: ProjectId, taskId: TaskId, resumeRun: TaskRunId | null) => Promise<TaskBudgetView>
  downloadRunSpec: (spec: RunTaskSpec) => Promise<boolean>
  getDelivery: (task: TaskView, id: DeliveryId) => Promise<TaskDeliveryDetail>
  getRunSpec: (projectId: ProjectId, taskId: TaskId, runId: TaskRunId) => Promise<RunTaskSpec>
  inspectRunInputEvidence: (projectId: ProjectId, taskId: TaskId, runId: TaskRunId) => Promise<RunInputEvidence>
  inspectRun: (task: TaskView, previous: TaskRunSummary | undefined, resume: boolean) => Promise<WorkspaceInspection>
  previewRunInput: (request: TaskRunPreviewRequest) => Promise<TaskRunInputPreview>
  startRun: (task: TaskView, input: Pick<TaskStartCommand, 'mode' | 'previousRun' | 'confirmation' | 'materials' | 'whenReady' | 'confirmedRoute' | 'confirmedScript'
  | 'confirmedProjectMemoryRevision' | 'confirmedInput' | 'includePreviousHistory' | 'nativeExecutor'
  | 'persistNativeThread' | 'retainCodelyHistory' | 'artifacts'>) => Promise<boolean>
  stopRun: (task: TaskView, runId: TaskRunId, force: boolean) => Promise<boolean>
  cancelRun: (task: TaskView, runId: TaskRunId) => Promise<boolean>
  recheckRun: (task: TaskView, runId: TaskRunId) => Promise<boolean>
}

function TaskBudgets({ task, resumeRun, sdk, read, t }: {
  task: TaskView
  resumeRun: TaskRunId | null
  sdk: boolean
  read: RunActions['taskBudgets']
  t: Translate
}) {
  const [view, setView] = useState<TaskBudgetView | null>()
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let current = true
    void read(task.projectId, task.id, resumeRun).then((value) => {
      if (current) setView(value)
    }, () => { if (current) setView(null) })
    return () => { current = false }
  }, [task.projectId, task.id, resumeRun, read, attempt])
  function amount(value: TaskBudgetView['sdkRequests'] | undefined) {
    if (view === undefined) return t('loading')
    if (value === null) return t('budgetUnconfigured')
    if (!value || value === 'unavailable') return t('budgetUnavailable')
    return t('budgetCounts', { used: value.used, limit: value.limit, remaining: Math.max(0, value.limit - value.used) })
  }
  return <>
    <dl className={css.facts}>
      {sdk && <><dt>{t('sdkRequestBudget')}</dt><dd>{amount(view?.sdkRequests)}</dd></>}
      <dt>{t('repairBudget')}</dt><dd>{amount(view?.repairs)}</dd>
    </dl>
    {(view === null || (sdk && view?.sdkRequests === 'unavailable')) && <Button variant="ghost" size="sm" onClick={() => {
      setView(undefined)
      setAttempt(n => n + 1)
    }}>{t('retry')}</Button>}
  </>
}

function NativeActivity({ run, t }: { run: TaskRunSummary; t: Translate }) {
  if (!run.nativeActivity && !(run.authorization?.executor === 'codely'
    && (run.state === 'finished' || run.state === 'failed' || run.state === 'interrupted'))) return null
  const kinds = Object.keys(run.nativeActivity ?? {}) as (keyof NonNullable<TaskRunSummary['nativeActivity']>)[]
  return <details className={css.history}>
    <summary>{t('native.heading')}</summary>
    <dl className={css.facts}>
      <dt>{t('runUsageTokens')}</dt>
      <dd>{run.nativeUsage ? t('native.usageCounts', {
        input: run.nativeUsage.inputTokens, output: run.nativeUsage.outputTokens, total: run.nativeUsage.totalTokens,
      }) : t('runUsageUnknown')}</dd>
      {run.nativeUsage && <>
        <dt>{t('runUsageSource')}</dt><dd>{t(`native.${run.nativeUsage.source}`)}</dd>
      </>}
    </dl>
    {run.nativeCheckpoint && <dl className={css.facts}>
      <dt>{t('nativeThreadId')}</dt><dd><code>{run.nativeCheckpoint.threadId}</code></dd>
      <dt>{t('nativeTurnId')}</dt><dd><code>{run.nativeCheckpoint.turnId}</code></dd>
    </dl>}
    {run.codelyCheckpoint && <dl className={css.facts}>
      <dt>{t('codelySessionId')}</dt><dd><code>{run.codelyCheckpoint.sessionId}</code></dd>
      <dt>{t('codelyDigest')}</dt><dd><code>{run.codelyCheckpoint.digest}</code></dd>
    </dl>}
    {kinds.length ? <dl className={css.facts}>{kinds.map(kind =>
      <Fragment key={kind}><dt>{t(`native.${kind}`)}</dt><dd>{run.nativeActivity?.[kind]}</dd></Fragment>)}</dl>
      : run.nativeActivity && <p>{t('native.empty')}</p>}
  </details>
}

function RunOutcome({ run, t }: { run: TaskRunSummary; t: Translate }) {
  return <>
    {run.endReason && <div>{t('endReason')} {run.endReason}</div>}
    {run.sdkFailure && <div>{t(`failure.${run.sdkFailure.code}`)}
      {run.sdkFailure.status !== undefined && <> · {t('httpStatus', { status: run.sdkFailure.status })}</>}
    </div>}
    {run.exitSource && <div>{t('exitSource')} {run.exitSource}</div>}
  </>
}

function SessionFacts({ point, t }: {
  point: Pick<TaskRunCheckpoint, 'sessionId' | 'receipt' | 'lastEvent'>
  t: Translate
}) {
  const event = point.lastEvent
  return <>
    <dt>{t('sessionId')}</dt><dd><code>{point.sessionId}</code></dd>
    <dt>{t('inputReceipt')}</dt><dd>{point.receipt ? <code>{point.receipt}</code> : t('noRecordedValue')}</dd>
    <dt>{t('lastEvent')}</dt><dd>{event ? <><code>#{event.seq} · {event.type}</code> · <time
      dateTime={new Date(event.time).toISOString()}>{new Date(event.time).toLocaleString()}</time></> : t('noRecordedValue')}</dd>
  </>
}

function ProjectMemoryPreview({ memory, t }: { memory: TaskboardProjectMemory; t: Translate }) {
  return <details className={css.history}>
    <summary>{t('projectMemory')} · {t('revision')} {memory.revision}</summary>
    <pre className={css.diff}>{memory.text}</pre>
  </details>
}

function PreviousCheckpoint({ point, source, t }: { point: TaskRunCheckpoint; source: TaskRunSummary | undefined; t: Translate }) {
  const previous = source?.runId === point.runId ? source : undefined
  const executor = previous?.authorization?.executor
  return <details className={css.history}>
    <summary>{t('previousCheckpoint')}</summary>
    <dl className={css.facts}>
      <dt>{t('runId')}</dt><dd><code>{point.runId}</code></dd>
      {previous && <><dt>{t('executionDirectory')}</dt><dd><code>{previous.workspace}</code></dd></>}
      {executor && <><dt>{t('executor')}</dt><dd>{t(executor === 'dsh-sdk' ? 'sdkExecutor' : executor)}</dd></>}
      <dt>{t('revision')}</dt><dd>{point.revision}</dd>
      {point.delivery && <>
        <dt>{t('delivery')}</dt><dd>{t('deliveryVersion', { version: point.delivery.version })} · <code>{point.delivery.id}</code></dd>
        <dt>{t('deliverySnapshot')}</dt><dd><code>{point.delivery.snapshot}</code></dd>
      </>}
      <SessionFacts point={point} t={t} />
    </dl>
  </details>
}

function RunInputFields({ input, t }: { input: TaskRunInputSnapshot; t: Translate }) {
  return <>
    <p className={css.prose}>{input.description}</p>
    {input.riskLevel && <p><strong>{t('riskLevel')}</strong> · {t(input.riskLevel)}</p>}
    {input.workflow && <WorkflowDetails workflow={input.workflow} milestone={input.milestone} t={t} />}
    {input.constraints && <p className={css.prose}><strong>{t('constraints')}</strong><br />{input.constraints}</p>}
    <section><h3>{t('inputCriteria')}</h3><ol>{input.acceptance.map((criterion, i) => <li key={i}>{criterion}</li>)}</ol></section>
    {input.reviewFeedback && <section><h3>{t('reviewFeedback')}</h3><p className={css.prose}>{input.reviewFeedback}</p></section>}
    {input.projectMemory && <ProjectMemoryPreview memory={input.projectMemory} t={t} />}
    {input.materials.map((material, i) => <details key={i} className={css.history}>
      <summary>{material.reference}</summary><pre className={css.diff}>{material.text}</pre>
    </details>)}
    {input.artifacts && <details className={css.history}>
      <summary>{t('deliveryReferences')}</summary>
      <ul>{input.artifacts.map(artifact => <li key={JSON.stringify(artifact)}>
        <code>{artifact.kind === 'file' ? artifact.path : artifact.check}</code> · {t('deliveryVersion', { version: artifact.version })}
      </li>)}</ul>
    </details>}
    {input.previousHistory && <details className={css.history}>
      <summary>{t('previousHistory')}</summary>
      <p>{t('historyPosition', { seq: input.previousHistory.capturedThroughSeq, generation: input.previousHistory.replaceGeneration })}</p>
      <p>{t('historyOmissions', { messages: input.previousHistory.omittedMessages, bytes: input.previousHistory.omittedBytes })}</p>
      {input.previousHistory.conversation.map((item, i) => <section key={i}>
        <strong>{t(item.role === 'user' ? 'historyUser' : 'historyAssistant')}</strong>
        <p className={css.prose}>{item.text}</p>
      </section>)}
    </details>}
  </>
}

function RunInputDialog({ projectId, taskId, run, previous, actions, t, close }: {
  projectId: ProjectId
  taskId: TaskId
  run: TaskRunSummary
  previous: TaskRunSummary | undefined
  actions: RunActions
  t: Translate
  close: () => void
}) {
  const { runId } = run
  const [spec, setSpec] = useState<RunTaskSpec>()
  const input = spec?.input
  const { getRunSpec } = actions
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [evidence, setEvidence] = useState<RunInputEvidence>()
  const [checkingEvidence, setCheckingEvidence] = useState(false)
  const checkEvidence = async () => {
    setCheckingEvidence(true)
    try {
      setEvidence(await actions.inspectRunInputEvidence(projectId, taskId, runId))
    } catch {
      setEvidence({ status: 'unavailable' })
    } finally {
      setCheckingEvidence(false)
    }
  }
  useEffect(() => {
    const controller = new AbortController()
    void getRunSpec(projectId, taskId, runId).then((value) => {
      if (!controller.signal.aborted) setSpec(value)
    }, () => {
      if (!controller.signal.aborted) setFailed(true)
    })
    return () => { controller.abort() }
  }, [projectId, taskId, runId, getRunSpec, attempt])
  return <Modal open title={t('savedInput')} closeLabel={t('close')} onClose={close}
    className={css.reviewModal ?? ''} contentClassName={css.reviewContent ?? ''}>
    {failed && <div role="alert">{t('inputReadFailed')} <Button variant="ghost" onClick={() => {
      setFailed(false)
      setAttempt(value => value + 1)
    }}>{t('retry')}</Button></div>}
    {!failed && !input && <p role="status">{t('loading')}</p>}
    {spec && input && <div className={css.section}>
      <h3>{input.title}</h3>
      <p>{t('revision')} {spec.revision}{spec.planRevision !== undefined && <> · {t('planRevision')} {spec.planRevision}</>}
        {spec.route && <> · {routeLabel(spec.route, spec.authorization?.executor, t)}</>}</p>
      {spec.inputBudget && <p>{t('inputPreview')} · {t('inputPreviewBytes', { used: spec.inputBudget.inputBytes, limit: spec.inputBudget.maxBytes })}</p>}
      <dl className={css.facts}>
        <SessionFacts point={run} t={t} />
        <dt>{t('executionDirectory')}</dt><dd><code>{spec.workspace.directory}</code></dd>
        {spec.workspace.branch && <><dt>{t('branch')}</dt><dd>{spec.workspace.branch}</dd></>}
        {spec.workspace.baseline && <><dt>{t('baseline')}</dt><dd><code>{spec.workspace.baseline}</code></dd></>}
      </dl>
      {!!run.inputAttemptedAt && <div className={css.section}>
        <Button size="sm" variant="outline" disabled={checkingEvidence} onClick={() => { void checkEvidence() }}>
          {t('inspectInputReceipt')}
        </Button>
        {evidence && <div role="status">
          {t(`inputEvidence.${evidence.status}`)}
          {evidence.status === 'observed' && <>
            {' · '}<code>{evidence.receipt}</code>{' · '}<code>#{evidence.position.seq}</code>
            {evidence.outcome && <> · {t(`run.${evidence.outcome}`)}</>}
          </>}
        </div>}
      </div>}
      {run.sessionNotIncluded && <p>{t('sessionNotIncluded')}</p>}
      {spec.previousCheckpoint && <PreviousCheckpoint point={spec.previousCheckpoint} source={previous} t={t} />}
      {spec.authorization && <details className={css.history}>
        <summary>{t('startAuthorization')}</summary>
        <dl className={css.facts}>
          <dt>{t('executor')}</dt><dd>{t(spec.authorization.executor === 'dsh-sdk' ? 'sdkExecutor' : spec.authorization.executor)}</dd>
          {spec.authorization.persistNativeThread && <><dt>{t('retainCodexThread')}</dt><dd>{t('operator-confirmed')}</dd></>}
          {spec.authorization.retainCodelyHistory && <><dt>{t('retainCodelyHistory')}</dt><dd>{t('operator-confirmed')}</dd></>}
          <dt>{t('modelRoute')}</dt><dd>{t(spec.authorization.routeSelection)}</dd>
          <dt>{t('authorizedScope')}</dt><dd>{t(spec.authorization.scope)}</dd>
          <dt>{t('authorizedAt')}</dt><dd><time dateTime={spec.authorization.authorizedAt}>
            {new Date(spec.authorization.authorizedAt).toLocaleString()}</time></dd>
          <dt>{t('startCommandId')}</dt><dd><code>{spec.authorization.commandId}</code></dd>
        </dl>
      </details>}
      <Button size="sm" variant="outline" onClick={() => { void actions.downloadRunSpec(spec) }}>{t('downloadRunSpec')}</Button>
      {spec.projectScript && <p><strong>{t('projectScript')}</strong> · {projectScriptLabel(spec.projectScript)}</p>}
      <RunInputFields input={input} t={t} />
    </div>}
  </Modal>
}

function StartRunDialog({ task, previous, delivery, milestone, route, defaultExecutor, actions, close, t }: {
  milestone?: number | undefined
  task: TaskView
  previous: TaskRunSummary | undefined
  delivery: TaskRunCheckpoint['delivery']
  route: TaskboardExecutionRoute
  defaultExecutor: TaskRunAuthorization['executor']
  actions: RunActions
  close: () => void
  t: Translate
}) {
  const [mode, setMode] = useState<WorkspaceMode>('original')
  const [executor, setExecutor] = useState(defaultExecutor)
  const [retainHistory, setRetainHistory] = useState(false)
  const [whenReady, setWhenReady] = useState(false)
  const [includeMemory, setIncludeMemory] = useState(false)
  const [includeHistory, setIncludeHistory] = useState(false)
  const [seen, setSeen] = useState<WorkspaceInspection>()
  const [failed, setFailed] = useState(false)
  const [checking, setChecking] = useState(true)
  const [materials, setMaterials] = useState<TaskStartCommand['materials']>([])
  const [artifacts, setArtifacts] = useState<DeliveryArtifactReference[]>([])
  const [artifactInventory, setArtifactInventory] = useState<DeliveryArtifactReference[] | null>()
  const [loadingArtifacts, setLoadingArtifacts] = useState(false)
  const [readingMaterials, setReadingMaterials] = useState(false)
  const [materialError, setMaterialError] = useState(false)
  const fileRead = useRef(0)
  const fileInput = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [showPreview, setShowPreview] = useState(false)
  const [check, setCheck] = useState(0)
  const [selected] = useState({ task, previous, delivery, milestone, route })
  const unavailable = executor !== 'dsh-sdk' && !route.nativeExecutors?.includes(executor)
  const taskChanged = task.version !== selected.task.version
  const routeChanged = route.state !== 'configured' || route.model !== selected.route.model || route.provider !== selected.route.provider
    || projectScriptLabel(route.projectScript) !== projectScriptLabel(selected.route.projectScript)
  const memory = selected.route.projectMemory
  const memoryChanged = includeMemory && route.projectMemory?.revision !== memory?.revision
  const confirmationChanged = taskChanged || routeChanged || memoryChanged
  const priorRun = selected.previous
  const historyAvailable = executor === 'dsh-sdk' && mode !== 'resume' && !!priorRun?.receipt && !!priorRun.lastEvent
    && (!priorRun.authorization || priorRun.authorization.executor === 'dsh-sdk')
  const includePreviousHistory = historyAvailable && includeHistory
  const retainedPosition = executor === 'codex' ? priorRun?.nativeCheckpoint : priorRun?.codelyCheckpoint
  const canResume = priorRun?.receipt && (priorRun.authorization?.executor ?? 'dsh-sdk') === executor
    && (executor === 'dsh-sdk' || (retainHistory && retainedPosition))
  const { getDelivery, inspectRun, previewRunInput, startRun } = actions
  const selectedDeliveryId = selected.delivery?.id
  const [observedInput, setObservedInput] = useState<{ request: TaskRunPreviewRequest; value: TaskRunInputPreview | null }>()
  const [previewAttempt, setPreviewAttempt] = useState(0)
  const previewRequest = useMemo((): TaskRunPreviewRequest | undefined => {
    const { provider, model } = selected.route
    if (executor !== 'dsh-sdk' || confirmationChanged || readingMaterials || materialError || !provider || !model) return
    return { projectId: selected.task.projectId, taskId: selected.task.id, expectedVersion: selected.task.version,
      mode: mode === 'resume' ? 'resume' : 'fresh', previousRun: selected.previous?.runId ?? null,
      confirmedRoute: { provider, model }, ...(includeMemory && memory && { confirmedProjectMemoryRevision: memory.revision }),
      ...(includePreviousHistory && { includePreviousHistory: true }), ...(artifacts.length > 0 && { artifacts }), materials }
  }, [selected, executor, confirmationChanged, readingMaterials, materialError, mode,
    includeMemory, memory, includePreviousHistory, artifacts, materials])
  const preview = observedInput?.request === previewRequest ? observedInput?.value : undefined
  const queueDisabled = busy || confirmationChanged || unavailable || checking || failed || !seen || readingMaterials || materialError
    || (executor === 'dsh-sdk' && !preview?.confirmation)

  const loadArtifacts = async () => {
    if (loadingArtifacts || !selectedDeliveryId) return
    setLoadingArtifacts(true)
    try {
      const evidence = await getDelivery(selected.task, selectedDeliveryId)
      const { reference, code, validationResults } = evidence
      const files = code?.files.map(({ path }) => ({ ...reference, kind: 'file' as const, path })) ?? []
      const checks = validationResults.map(({ check }) => ({ ...reference, kind: 'validation' as const, check }))
      setArtifactInventory([...files, ...checks])
    } catch {
      setArtifactInventory(null)
    } finally {
      setLoadingArtifacts(false)
    }
  }

  useEffect(() => {
    if (!previewRequest) return
    const controller = new AbortController()
    void previewRunInput(previewRequest).then((value) => {
      if (!controller.signal.aborted) setObservedInput({ request: previewRequest, value })
    }, () => {
      if (!controller.signal.aborted) setObservedInput({ request: previewRequest, value: null })
    })
    return () => { controller.abort() }
  }, [previewRequest, previewRunInput, previewAttempt])

  useEffect(() => {
    const controller = new AbortController()
    void inspectRun(selected.task, selected.previous, mode === 'resume').then((result) => {
      if (!controller.signal.aborted) {
        setSeen(result)
        setChecking(false)
      }
    }, () => {
      if (!controller.signal.aborted) {
        setFailed(true)
        setChecking(false)
      }
    })
    return () => { controller.abort() }
  }, [inspectRun, check, mode, selected])

  const inspect = (selection: WorkspaceMode, again = false) => {
    setFailed(false)
    setChecking(true)
    setMode(selection)
    if (selection !== 'isolated') setWhenReady(false)
    if (again) setCheck(value => value + 1)
  }
  const selectMaterials = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    const request = ++fileRead.current
    setReadingMaterials(true)
    setMaterialError(false)
    try {
      const contents = await Promise.all(files.map(async file => ({ reference: file.name, text: await file.text() })))
      if (request === fileRead.current) setMaterials(contents)
    } catch {
      if (request === fileRead.current) {
        setMaterials([])
        setMaterialError(true)
      }
    } finally {
      if (request === fileRead.current) setReadingMaterials(false)
    }
  }
  const submit = async () => {
    const { provider, model } = selected.route
    if (queueDisabled || !provider || !model) return
    setBusy(true)
    try {
      if (await startRun(selected.task, {
        ...(executor === 'codex' && retainHistory && { persistNativeThread: true }),
        ...(executor === 'codely' && retainHistory && { retainCodelyHistory: true }),
        ...(executor !== 'dsh-sdk' && { nativeExecutor: executor }),
        confirmedRoute: { provider, model }, ...(selected.route.projectScript && { confirmedScript: selected.route.projectScript }),
        ...(includeMemory && memory && { confirmedProjectMemoryRevision: memory.revision }),
        ...(preview?.confirmation && { confirmedInput: preview.confirmation }),
        ...(includePreviousHistory && { includePreviousHistory: true }),
        ...(previewRequest?.artifacts && { artifacts: previewRequest.artifacts }),
        ...(whenReady && mode === 'isolated' && { whenReady: true as const }),
        previousRun: selected.previous?.runId ?? null, mode: mode === 'resume' ? 'resume' : 'fresh',
        confirmation: mode === 'isolated' ? null : seen, materials,
      })) close()
    } finally { setBusy(false) }
  }
  return (
    <Modal open onClose={close} closeLabel={t('close')} title={t('startRun')}
      className={css.reviewModal ?? ''} contentClassName={css.reviewContent ?? ''}>
      <div className={css.form}>
        {(!!route.nativeExecutors?.length || unavailable) && <div className={css.controls} role="group" aria-label={t('executor')}>
          {(['dsh-sdk', ...(route.nativeExecutors ?? [])] as const).map(option => <Pill key={option}
            active={executor === option} aria-pressed={executor === option}
            onClick={() => {
              if (option === executor) return
              setExecutor(option)
              setRetainHistory(false)
              if (mode === 'resume') inspect('original')
            }}>
            {t(option === 'dsh-sdk' ? 'sdkExecutor' : option)}
          </Pill>)}
        </div>}
        <div className={css.controls} role="group" aria-label={t('executionDirectory')}>
          {(['original', 'isolated', 'resume'] as const).map(option => (
            <Pill key={option} active={mode === option} aria-pressed={mode === option}
              disabled={(option === 'resume' && !canResume) || (option === 'isolated' && !seen?.repository)}
              onClick={() => { if (option !== mode) inspect(option) }}>{t(option)}</Pill>
          ))}
        </div>
        {executor !== 'dsh-sdk' && !unavailable && <Checkbox checked={retainHistory}
          onChange={(checked) => {
            setRetainHistory(checked)
            if (!checked && mode === 'resume') inspect('original')
          }}
          label={t(executor === 'codex' ? 'retainCodexThread' : 'retainCodelyHistory')} />}
        {executor !== 'dsh-sdk' && <p>{t('nativePolicy')}</p>}
        <p>{selected.route.provider && selected.route.model && routeLabel({ provider: selected.route.provider, model: selected.route.model }, executor, t)} · {t('revision')} {selected.task.revision}</p>
        <TaskBudgets key={mode === 'resume' ? priorRun?.runId : 'fresh'} task={selected.task}
          resumeRun={mode === 'resume' ? priorRun?.runId ?? null : null} sdk={executor === 'dsh-sdk'} read={actions.taskBudgets} t={t} />
        {selected.route.projectScript && <p><strong>{t('projectScript')}</strong> · {projectScriptLabel(selected.route.projectScript)}</p>}
        {selected.task.riskLevel && <p><strong>{t('riskLevel')}</strong> · {t(selected.task.riskLevel)}</p>}
        {selected.task.workflow && <WorkflowDetails workflow={selected.task.workflow} milestone={selected.milestone} t={t} />}
        {selected.previous && mode !== 'resume' && <p>{t('freshSessionContext')}</p>}
        {selected.previous && <PreviousCheckpoint
          point={preview?.previousCheckpoint ?? { ...selected.previous, delivery: selected.delivery }} source={selected.previous} t={t} />}
        {selected.previous?.sessionNotIncluded && mode === 'resume' && <p>{t('restoreSessionFiles')}</p>}
        {unavailable && <div role="alert">{t('executorUnavailable', { executor: t(executor) })}</div>}
        {routeChanged && <div role="alert">{t('routeChanged')}</div>}
        {taskChanged && <div role="alert">{t('taskChanged')}</div>}
        {checking && <div role="status">{t('checkingDirectory')}</div>}
        {failed && <div role="alert">
          {t('directoryCheckFailed')} <Button variant="ghost" size="sm" onClick={() => { inspect(mode, true) }}>{t('retry')}</Button>
        </div>}
        {seen && !checking && !failed && <dl className={css.facts}>
          <dt>{t('projectDirectory')}</dt><dd>{seen.directory}</dd>
          {seen.branch && <><dt>{t('branch')}</dt><dd>{seen.branch}</dd></>}
          {seen.head && <><dt>{t('commit')}</dt><dd><code>{seen.head}</code></dd></>}
          {seen.dirty && <><dt>{t('status')}</dt><dd>{t('localChanges')}</dd></>}
        </dl>}
        {seen && mode !== 'isolated' && !taskChanged && !checking && !failed &&
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => { inspect(mode, true) }}>{t('recheckDirectory')}</Button>}
        {mode === 'isolated' && <Checkbox checked={whenReady} onChange={setWhenReady} label={t('claimOnce')} />}
        {memory?.text && <>
          <ProjectMemoryPreview memory={memory} t={t} />
          <Checkbox checked={includeMemory} disabled={busy} onChange={setIncludeMemory} label={t('includeProjectMemory')} />
          {memoryChanged && <div role="alert">{t('runProjectMemoryChanged')}</div>}
        </>}
        {historyAvailable && <Checkbox checked={includeHistory} onChange={setIncludeHistory} disabled={busy}
          label={t('includePreviousHistory')} />}
        {executor === 'dsh-sdk' && selectedDeliveryId && <details className={css.history}
          onToggle={(event) => {
            if (event.currentTarget.open && artifactInventory === undefined) void loadArtifacts()
          }}>
          <summary>{t('deliveryReferences')}</summary>
          {loadingArtifacts && <p role="status">{t('loading')}</p>}
          {artifactInventory === null && <div role="alert">{t('deliveryReadFailed')}
            <Button variant="ghost" size="sm" disabled={loadingArtifacts} onClick={() => { void loadArtifacts() }}>{t('retry')}</Button>
          </div>}
          {artifactInventory?.length === 0 && <p>{t('noDeliveryReferences')}</p>}
          {artifactInventory?.map(artifact => <Checkbox key={JSON.stringify(artifact)} disabled={busy}
            checked={artifacts.includes(artifact)}
            onChange={(checked) => {
              setArtifacts(items => checked ? [...items, artifact] : items.filter(item => item !== artifact))
            }}
            label={artifact.kind === 'file' ? artifact.path : artifact.check} />)}
        </details>}
        <label>{t('materials')}
          <input ref={fileInput} type="file" accept="text/*,.md,.json,.yaml,.yml,.ts,.js,.txt" multiple disabled={busy}
            onChange={(event) => { void selectMaterials(event) }} />
        </label>
        {(materials.length > 0 || materialError) && <div>
          <Button size="sm" variant="ghost" disabled={busy || readingMaterials} onClick={() => {
            if (fileInput.current) fileInput.current.value = ''
            setMaterials([])
            setMaterialError(false)
          }}>{t('clearMaterials')}</Button>
        </div>}
        {materialError && <div role="alert">{t('materialFailed')}</div>}
        {previewRequest && preview === undefined && <p role="status">{t('loadingInputPreview')}</p>}
        {preview === null && <div role="alert">{t(includePreviousHistory ? 'previousHistoryUnavailable' : 'inputPreviewFailed')}
          <Button size="sm" variant="ghost" onClick={() => {
            setObservedInput(undefined)
            setPreviewAttempt(value => value + 1)
          }}>{t('retry')}</Button></div>}
        {preview?.input && <details className={css.history} open={showPreview}
          onToggle={(event) => { setShowPreview(event.currentTarget.open) }}>
          <summary>{t('inputPreview')} · {t('inputPreviewBytes', { used: preview.inputBytes, limit: preview.maxBytes })}</summary>
          {showPreview && <>
            <h3>{preview.input.title}</h3>
            <RunInputFields input={preview.input} t={t} />
          </>}
        </details>}
        {preview && !preview.confirmation && <div role="alert">
          {t('inputPreviewBytes', { used: preview.inputBytes, limit: preview.maxBytes })} · {t('inputPreviewOverBudget')}
        </div>}
        {preview && mode === 'resume' && <p>{t('resumedInputBudget')}</p>}
        <div className={css.formEnd}>
          <Button variant="ghost" onClick={close}>{t('cancel')}</Button>
          <Button variant="primary" disabled={queueDisabled}
            onClick={() => { void submit() }}>{t('queueRun')}</Button>
        </div>
      </div>
    </Modal>
  )
}

/**
 * Render Run status, launch choices and targeted stop controls.
 * @param props - task detail, launcher configuration and authenticated actions.
 * @returns the Run section and any active confirmation dialog.
 */
export function RunPanel({ detail, route, defaultExecutor, actions, t }: {
  detail: TaskDetail
  route: TaskboardExecutionRoute | null
  defaultExecutor: TaskRunAuthorization['executor']
  actions: RunActions
  t: Translate
}) {
  const { task, runs } = detail
  const [inputId, setInputId] = useState<TaskRunId>()
  const [usageId, setUsageId] = useState<TaskRunId>()
  const inputRun = runs.find(run => run.runId === inputId)
  const usageRun = runs.find(run => run.runId === usageId)
  const latest = runs.at(-1)
  const active = latest?.state === 'preparing' || latest?.state === 'running'
  const waiting = latest?.state === 'queued'
  const previous = runs.findLast(run => run.state !== 'queued' && run.state !== 'canceled')
  const [confirm, setConfirm] = useState<'start' | 'force' | null>(null)
  const [acknowledged, setAcknowledged] = useState(false)
  function historyActions(run: TaskRunSummary) {
    const executor = run.authorization?.executor
    return <div className={css.controls}>
      <Button size="sm" variant="ghost" onClick={() => { setInputId(run.runId) }}>{t('savedInput')}</Button>
      {(run.receipt || run.inputAttemptedAt) && (!executor || executor === 'dsh-sdk') &&
        <Button size="sm" variant="ghost" onClick={() => { setUsageId(run.runId) }}>{t('runUsage')}</Button>}
    </div>
  }
  return (
    <section className={css.section} aria-label={t('runs')}>
      <header className={css.detailHeading}>
        <h3>{t('runs')}</h3>
        {task.status === 'todo' && !waiting && !active && !task.archived && <Button variant="primary" size="sm"
          disabled={!route || route.state !== 'configured' || task.acceptance.length === 0 || !task.description.trim()}
          onClick={() => { setConfirm('start') }}>{t('startRun')}</Button>}
      </header>
      {task.status === 'todo' && route?.state !== 'configured' && <p className={css.muted}>{t('routeUnavailable')}</p>}
      {task.status === 'todo' && route?.state === 'configured' && task.acceptance.length === 0 && <p>{t('criteriaRequired')}</p>}
      {latest && <div className={css.section}>
        <div className={css.controls}>
          <Tag tone={latest.connection === 'suspect' ? 'warning' : 'neutral'}>{t(`run.${latest.state}`)}</Tag>
          {latest.control !== 'normal' && <Tag>{t(`control.${latest.control}`)}</Tag>}
          {latest.whenReady && <Tag>{t('authorizedOnce')}</Tag>}
          {latest.connection === 'suspect' && <Tag tone="warning">{t('connectionSuspect')}</Tag>}
          {latest.revision !== task.revision && <Tag tone="warning">{t('runRevision')} {latest.revision}</Tag>}
        </div>
        {historyActions(latest)}
        {latest.route && <div>{routeLabel(latest.route, latest.authorization?.executor, t)}</div>}
        <NativeActivity run={latest} t={t} />
        {latest.lastEvent && <div className={css.muted}>{t('lastEvent')} <code>{latest.lastEvent.type}</code></div>}
        <RunOutcome run={latest} t={t} />
        {latest.launchFailure && <div>{t('launchFailure')} {latest.launchFailure}</div>}
        {latest.inputAttemptedAt && !latest.receipt && (!active || latest.connection === 'suspect') && <div>{t('inputUnknown')}</div>}
        {latest.sessionNotIncluded && <div>{t('sessionNotIncluded')}</div>}
        {latest.stopFailure && <div>{t(`stop.${latest.stopFailure}`)}</div>}
        <div className={css.controls}>
          {waiting && <Button variant="outline" size="sm"
            onClick={() => { void actions.cancelRun(task, latest.runId) }}>{t('cancelRun')}</Button>}
          {active && latest.control === 'normal' && <Button variant="outline" size="sm"
            onClick={() => { void actions.stopRun(task, latest.runId, false) }}>{t('stopRun')}</Button>}
          {active && latest.stopFailure && <>
            <Button variant="outline" size="sm" onClick={() => { void actions.recheckRun(task, latest.runId) }}>{t('recheckRun')}</Button>
            <Button variant="ghost" size="sm" onClick={() => { setAcknowledged(false); setConfirm('force') }}>{t('forceStop')}</Button>
          </>}
        </div>
      </div>}
      {runs.length > 1 && <details className={css.history}>
        <summary>{t('previousRuns')}</summary>
        <ol>{runs.slice(0, -1).map(run => (
          <li key={run.runId}>{t(`run.${run.state}`)} · {t('revision')} {run.revision}
            {run.route && <> · {routeLabel(run.route, run.authorization?.executor, t)}</>}
            {historyActions(run)}
            <RunOutcome run={run} t={t} />
            <NativeActivity run={run} t={t} /></li>
        ))}</ol>
      </details>}
      {inputRun && <RunInputDialog key={inputRun.runId} projectId={task.projectId} taskId={task.id} run={inputRun}
        previous={runs.find(run => run.runId === inputRun.previousRun)} actions={actions} t={t} close={() => { setInputId(undefined) }} />}
      {usageRun && <RunUsageDialog key={usageRun.runId} projectId={task.projectId} taskId={task.id} runId={usageRun.runId}
        read={actions.runUsage} t={t} close={() => { setUsageId(undefined) }} />}
      {confirm === 'start' && route && <StartRunDialog task={task} previous={previous}
        delivery={detail.deliveries.find(item => item.runId === previous?.runId)} milestone={detail.nextMilestone}
        route={route} defaultExecutor={defaultExecutor} actions={actions} t={t} close={() => { setConfirm(null) }} />}
      {confirm === 'force' && latest && <Modal open onClose={() => { setConfirm(null) }} title={t('forceStop')} closeLabel={t('close')}
        footer={<Button variant="primary" disabled={!acknowledged} onClick={() => {
          void actions.stopRun(task, latest.runId, true).then((ok) => { if (ok) setConfirm(null) })
        }}>{t('forceStop')}</Button>}>
        <Checkbox checked={acknowledged} onChange={setAcknowledged} label={t('forceAcknowledge')} />
      </Modal>}
    </section>
  )
}
