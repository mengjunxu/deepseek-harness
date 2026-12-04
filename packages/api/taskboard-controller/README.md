---
description: "Authenticated Taskboard project and task commands in the Web Host."
kind: "package-reference"
---

# @deepseek-ai/dsh-api-taskboard-controller

English | [中文](README.zh.md)

## Summary

The Web Host exposes project bindings, task requirements and activity through the authenticated `taskboard` Remote namespace. The shipped Web profile routes its authoritative storage domain to SQLite under the Harness home.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)

<a id="use-this-package"></a>
## Use this package

### Enable local SDK dispatch

Use a macOS graphical login and the same DSH build for the Web Host and SDK. Create a local deployment patch with an absolute, private Session root. Read the key from the credential environment supplied to the Host.

```yaml
- id: taskboard-controller
  config:
    worktreeRoot: !!js dshHomePath('taskboard', 'worktrees')
    execution:
      reference: local-deepseek
      sessionRoot: /absolute/private/taskboard-sessions
      provider: deepseek-official
      model: deepseek-v4-pro
      dispatch: true
      env:
        DEEPSEEK_API_KEY: !!js process.env.DEEPSEEK_API_KEY
```

Start `dsh web --patch /absolute/path/taskboard.yml` and open the authenticated local page. Register a workspace and check **Execution settings** before starting a Run. The SDK checks its configured provider, model and permissions at startup. An inconclusive stop keeps the execution slot and working directory reserved. Set the controller’s `maxParallelRuns` (1–32, default 1) to run independent workspaces concurrently. Hosts sharing a database should use the same limit. Runs that share a Git checkout or have overlapping directories take turns.

### Use OpenAI for Taskboard Runs

Save this SDK patch as `/absolute/private/taskboard-openai-sdk.yml`. It uses the installed OpenAI catalog and resolves the key from the SDK environment.

```yaml
- id: llm-pi-ai
  config:
    providers:
      openai:
        apiKeyEnv: OPENAI_API_KEY
```

Save the following Web Host patch as `/absolute/private/taskboard-openai.yml`, replace both paths with local absolute paths and supply `OPENAI_API_KEY` to the Web Host. Start `dsh web --patch /absolute/private/taskboard-openai.yml` and confirm **openai · gpt-5.4-mini** in the Run dialog. Tasks using this route share the Host’s OpenAI credential. An operator can start multiple tasks from one signed-in page. Each fresh Run has its own Session and confirmed input.

```yaml
- id: taskboard-controller
  config:
    worktreeRoot: !!js dshHomePath('taskboard', 'worktrees')
    execution:
      reference: local-openai
      sessionRoot: /absolute/private/taskboard-sessions
      provider: openai
      model: gpt-5.4-mini
      dispatch: true
      patches:
        - /absolute/private/taskboard-openai-sdk.yml
      env:
        OPENAI_API_KEY: !!js process.env.OPENAI_API_KEY
```

### Select a native executor

Install the Codex or ACP adapter where the SDK Loader can resolve it. Set `execution.nativeExecutors.codex` or `execution.nativeExecutors.codely` on the Web Host to the absolute path of its SDK overlay. Each overlay registers one provider under the matching name. Use the Codex package `@deepseek-ai/dsh-subagent-codex` with `permissionMode: never`. For Codely, configure `@deepseek-ai/dsh-subagent-acp` with `providerName: codely`, the installed `codely` command, `--experimental-acp`, `--path-policy strict` and `permission: reject`. Taskboard requires an adapter with `usesParentCwd` enabled and refuses an ACP deployment with a working-directory override before starting the child. Configure the native model, credentials and file permissions in that deployment.

Select the executor in the start dialog, or pass its name as `nativeExecutor` with `confirmedRoute` to `startRun`. The Host saves the selection and checks the overlay contents again at dispatch. One fresh native invocation receives the recorded SDK input. Its structured report enters the ordinary project checks and human review. An unavailable adapter, failed invocation or malformed report fails the Run. After stopping a native Run, start a fresh Run to continue the task.

After a native adapter returns, the SDK saves tool and permission counts against the active Run before validating its delivery. The summary survives Host restart and backup. An interrupted SDK can exit before it saves the summary.

The active SDK sends attributable native token counts with its tool activity. The Host checks the source against the Run’s authorized executor and stores the counts with that Run. The counts are available in Run history, handoffs and business backups, even without the original native transcript.

For an explicitly confirmed Codex Run, `persistNativeThread: true` retains its conversation on the executor device. The SDK records a completed native turn under the active lease alongside its tool counts. Run history and backups carry the thread and turn IDs together with the Run admission and workspace. The backup contains only these references to native history. For continuation, explicitly confirm Codex and retention again, set `mode: resume`, and confirm the prior Run and its workspace. The adapter reads and reopens the retained thread, verifies its latest completed turn, and submits one new input.

For Codely, enable `codelyHistory: true` in the ACP overlay. A Run with `nativeExecutor: codely` and `retainCodelyHistory: true` records the verified native session ID and history digest in SQLite under its active lease. To continue after a return, authorize Codely history again and select the previous Run and its original directory. The Host loads the receipt from that Run. The adapter checks the saved history before sending the feedback and verifies the new position before delivery. Restoring a backup also requires the original SDK and Codely history on that device.

When the adapter verifies a retained Codely Run's token counts against its local journal, the Host saves those totals alongside the history receipt under the active lease. Run history and backups carry the source and totals. The journal remains on the executor's device.

### Upgrade or roll back

Wait for active Runs to finish. Download a Taskboard backup, then stop all Web Hosts using the database. Copy the stopped instance’s `taskboard` directory under the Harness home, including SQLite sidecar files if present. Preserve the configured Session root, workspaces and deployment patches separately. Use a separate local instance to check the upgrade first. Restore the metadata archive into an empty Taskboard and place the original Session files under the configured Session root before continuing a Run. If a version is unsupported, keep both the database and the original Session files and reopen a compatible instance from the pre-upgrade copy.

To rehearse a local upgrade, build the previous and target revisions in separate checkouts. In the target checkout, run `node apps/web/tests/fixtures/taskboard-smoke.mjs --upgrade-from /absolute/previous/apps/cli/lib/bin.js`. The probe writes task revisions and a comment through the previous Web Host, stops it, then tests the upgrade and rollback on two private copies of the database directory.

### Request a validation coverage review

To enable **Request model review**, configure the provider on the Web Host. For OpenAI, apply the `llm-pi-ai` provider block above to the Web Host, supply its `OPENAI_API_KEY`, and add the following fields to the existing `taskboard-controller` configuration.

```yaml
review:
  provider: openai
  model: gpt-5.4-mini
  maxOutputTokens: 512
  timeoutMs: 30000
  maxAttempts: 2
```

The operator selects a delivery and confirms the displayed route. The reviewer receives the same JSON as **Download review summary**, with a request to assess validation coverage. Each attempt records its route, deadline, delivery fingerprint and outcome. The dedicated review Session preserves the exact model input. The model has no tools. A failed or unconfirmed attempt can be retried explicitly within the configured limit after its deadline or failure. Human acceptance, return and any waivers still require an operator decision.

Use a completed assessment to draft return feedback, then edit the text and return the delivery. Taskboard records the selected assessment ID with the human decision. Returning makes the task available for a new Run. The operator must confirm that Run before the executor receives the feedback.

### Project and task commands

Use `ctx.remote.taskboard.createProject` with an existing absolute directory, a project UUID, a command UUID and expected version zero. Create a task with its own UUID and expected version zero. Later writes supply the owning project, task, expected version and a fresh command UUID. Retrying the same command and payload returns its original receipt. A version conflict requires reloading the task before issuing a new command.

The optional `constraints` field on a task holds the operator’s instructions for execution. Omit it on edit to keep existing constraints or send empty text to clear them. Changing constraints creates a requirements revision. The optional `riskLevel` accepts `low`, `medium` or `high`. Omit it on edit to retain the level, or pass `null` to clear it. Changing the level creates a revision. The SDK input and `taskboard_read` use the revision saved when the Run was admitted. Select `task.quick.v1` for direct execution or `task.standard.v1` with an ordered `steps` array for an optional operator-written plan. Omit `workflow` on edit to retain it or send `null` to clear the selection. The Run input and `taskboard_read` retain the selected version and steps.

For `task.milestone.v1`, supply a nonempty ordered `steps` array. Each authorized Run records its one-based `milestone`. Its delivery must cover the stage goal and, at the last stage, the task acceptance criteria. Accepting an intermediate delivery returns the task to To do. Returning a delivery retries the same stage on the next authorized Run. Reopening a task or revising its requirements restarts the plan at stage one. Backup restoration checks the saved stage against the human decisions in order.

Read `runTaskSpec(projectId, taskId, runId)` for the versioned specification captured at admission, including the workspace baseline, route, operator authorization, previous checkpoint and original SDK input. A missing historical route, authorization or checkpoint is returned as `null`.

When a Run selected an explicit workflow, its specification and project handoff include `planRevision`. This identifies the requirements revision that introduced the workflow template and steps used by that Run. Later edits to the title or description can advance the requirements revision while retaining the same plan revision.

Use `inspectRunInputEvidence` to look for the admitted input’s receipt and associated turn ending in its original local SDK Session. The result distinguishes an unattempted input, an unconfirmed receipt, an unavailable check and a matching receipt. The check returns Session metadata and preserves the recorded Run state, directory lease and queue.

Use `executionRoute(projectId)` to read the current project memory. An operator replaces it with `setProjectMemory(projectId, expectedRevision, text)`. Use revision zero on a project without memory and empty text to clear it. Each change advances the revision. Text is limited to 4096 UTF-8 bytes. A Run can include the current nonempty memory by sending its revision as `confirmedProjectMemoryRevision`. The Host rejects a changed revision at admission and saves the confirmed text with the Run. It is included in the SDK user message and the business backup.

`previewRunInput(request)` returns the exact new SDK message, the predecessor checkpoint and the serialized UTF-8 byte count. Set `execution.contextInputMaxBytes` to cap new messages prepared by the preview. The default is 65,536 bytes. When the Web Host has context window metadata for the exact SDK model route, the smaller of that cap and one quarter of the model window at four bytes per token applies. The cap estimates space for the new message. The SDK manages the system prompt, tools and any resumed Session history.

A preview that fits supplies a digest for `startRun.confirmedInput`. The Host rechecks the digest and size in the admission transaction against the exact message, task version, mode, model route and predecessor. Oversized previews return the count and limit without echoing the message. Existing callers may omit the digest. `runTaskSpec` includes the admitted count and limit when a preview was confirmed. A business backup validates that confirmation against the stored input.

Select files and deterministic checks from the previous Run’s delivery in the start dialog. Operator RPC clients can pass the `artifacts` references from any sealed delivery in the same project to `previewRunInput` and `startRun`. The SDK receives the confirmed references as metadata in the new user message. Their JSON bytes count towards the existing input budget. The Run specification and project handoff retain the selection after backup restoration.

### Limit work per task

Set the controller's optional `maxRepairRunsPerTask` to limit how many Runs can acquire a lease after a human returns a delivery. The limit counts across task revisions. A queued repair canceled before it acquires a lease leaves the allowance available. Use zero to disallow repair Runs.

For SDK model requests, add the following file to `execution.patches` on the Web Host. Set the exact provider, model and usage source for your deployment, and put the SQLite file in a private Host directory outside the task workspaces. The controller supplies a stable request budget identity for the Task across SDK Sessions. The policy counts attempts to its configured routes and keeps the SQLite receipts across Host restarts. Keep that SQLite budget database when migrating the deployment. A Taskboard business backup includes the repair history.

```yaml
- id: storage-domain
  config:
    backend: json
    routes:
      request_budget: sqlite
- insert:
    - id: storage-sqlite
      name: '@deepseek-ai/dsh-storage-sqlite'
      config:
        path: /absolute/private/taskboard-requests.db
    - id: request-budget-policy
      name: '@deepseek-ai/dsh-request-budget-policy'
      config:
        budgets:
          - id: !!js process.env.DSH_TASKBOARD_REQUEST_BUDGET_ID
            usageSource: unknown
            maxRequests: 10
            routes:
              - provider: deepseek-official
                models: [deepseek-v4-pro]
```

The SDK patch governs the configured SDK route. Native executor requests and separate Host coverage reviews each use their own controls. The budget is a local request count.

The start dialog reads claimed repairs and the total task allowance for the selected SDK route. Pending reservations count as used. A missing task rule appears as unconfigured. The dialog shows the SDK budget as unavailable when the ledger is unreadable, the profile has active nested plugin groups or includes, or budget settings require runtime evaluation. Opening the dialog reserves no requests. Session caps and slots reserved for execute intent still apply at dispatch.

<a id="inspect-sdk-request-usage"></a>
### Inspect SDK request usage

To record usage for new SDK requests, add the [request accounting overlay](../../../apps/cli/config/examples/request-accounting.yml) to the controller's `execution.patches`. The optional plugin writes settlement metadata into the SDK Session. Preserve the original Session files when restoring a Taskboard backup to retain this evidence.

Call `runUsage(projectId, taskId, runId, before)` with `null` to read the latest 50 records. Use the returned `nextBefore` for the next older page. Each record identifies a settled loop request by its Session sequence and shows the serving route, usage source, outcome and adapter counters. The Host verifies the Run's saved Session position and input receipt, then attributes records only when their step belongs to the turn that claimed that receipt. The read reports unavailable when the evidence cannot be verified. The request budget counts policy reservations and is tracked separately.

For a fresh SDK Session, `includePreviousHistory` selects the previous SDK Run on the same task. The Host verifies its input receipt and saved event position before folding the source prefix. It retains text from user and assistant messages and compaction summaries within the space left by the task, project memory and files. It rejects a missing source, a mismatched position or a selection with no room for text. The SDK receives the excerpt as untrusted background in `previousHistory` of its new user message. The immutable input and backup retain the source Run, Session, event position, logical format, surface replacement generation, omitted text counts and retained messages. A fresh Session can use an excerpt prepared for a different model route.

Read one Run’s saved SDK input with `runInput(projectId, taskId, runId)`. The result includes its original requirements, return feedback and selected material text, even after queue cancellation or metadata restore. Reading this record uses the Taskboard database and sends no input to the Session.

Read project cards with `listTasks` and revision snapshots and activity with `detail`. Use `reorderTask` to move a card before another card in its project, or to the end. Planning moves a backlog task to todo. Canceling and archiving retain its history, and explicit reopening returns a terminal task to todo. The Run’s `lastEvent` gives the greatest observed event position in its bound Session. After SDK disconnection, the Host marks the connection suspect and reads the stored Session to recover missed events when it finds the Run's input receipt. The Run and lease stay active until their own lifecycle settles. Read the Session log for event payloads.

For incremental reads, call the authenticated operator method `activityPage(projectId, taskId, cursor, limit)` with a null cursor and a positive integer limit. Each page returns activities in commit order, a cursor and `hasMore`. Save the cursor after processing the page. An empty page retains it so the same client can poll for later writes. The cursor remains valid after a Host restart when the task and the command at its saved position still match. An absent or out-of-project task returns null.

Use `pendingRunInteractions` to read a Run's open questions and approvals. Submit an answer through `answerRunInteraction` with the project, task, Run, request ID and matching kind. Approval accepts a one-time allowance, rejection or cancellation. The request becomes unavailable after an answer, withdrawal or disconnection. Run detail retains request IDs and their states. An answered record reflects the operator's submission. The Session records the tool result or policy decision.

Use `inspectProject` to display a registered project's canonical path, branch, commit and local changes. For continuation, `inspectPriorWorkspace` reads the latest inactive Run's directory. Original-directory execution rechecks the operator's selection after admission. Isolated execution creates a worktree at the pinned commit under the configured `worktreeRoot`.

Use `startRun` to queue the current task revision. Pass the provider and model shown to the operator in `confirmedRoute` to reject a change before admission. Clients that omit this field select the project’s configured route at admission. New Run histories and project handoffs record the selected provider and model. The default fresh mode accepts the result of `inspectProject` for original-directory execution, or `null` for isolation. Include the previous Run ID when retrying and supply the materials selected for this Run. For `mode: resume`, pass the previous Run and the result of `inspectPriorWorkspace`. The Host checks the original Session at admission and again before SDK launch. Its log must contain the saved input receipt and last observed event when recorded. The SDK reopens that Session with the saved directory and an empty inbox before accepting new input. Enable queue requests with the Host's `execution` configuration, which supplies the project configuration reference, absolute `sessionRoot`, provider and model. An equivalent replay returns the original receipt and Run ID even if the execution configuration has since been removed. Use `cancelQueuedRun` to cancel before the Run acquires the slot. New operator starts retain their command, admission time, expected task version, selected executor and single-run queue scope. The Run detail and project handoff distinguish an explicitly confirmed route from one selected by deployment settings. A historical record without these facts omits the authorization.

Use `setRelations` to set a parent and prerequisites in the same project. The parent groups tasks. Every prerequisite must reach human acceptance before dispatch. An operator can pass `whenReady: true` to `startRun` to authorize one fresh, isolated Run of the selected requirements. Cancel a waiting authorization before editing its requirements or relationships. A failure, return or backup restore requires a new operator command to run again.

Use `stopRun` with the selected Run ID and current task version. A graceful request targets that Run's SDK child. After an unconfirmed stop, use `recheckRunStop` to observe the same child and tool-process scope without sending a signal, or issue an explicit force request through `stopRun`. The task detail reports the reason the lease remains held. An occupied or unverified scope keeps the directory locked. After the Host verifies runtime and scope exit, it releases the lease and dispatches the next queued Run.

On macOS, the Host saves the launchd coalition, job, boot identity and private ownership lock before prompting. Recovery first acquires that lock. On Windows, the Host saves the local Job Object identity before launching the SDK. A restarted Host on the same Windows installation verifies the Job's exit receipt and that the Job is gone before it reads the original Session and releases the lease. See the [SDK process scopes](../../sdk/client/README.md).

Use `deliveryDetail` to read the original criteria, verification evidence and code inventory. Use `deliveryDiff` with a path from that inventory while the workspace matches the sealed fingerprint. Git deliveries list changes against the Run’s pinned commit and include non-ignored untracked files. Outside Git, review covers the files declared in the delivery and displays their current contents. Binary files and files beyond `gitOutputMaxBytes` return a display status. Use `exportReviewPackage` to read validation coverage for that delivery. The versioned JSON contains its identifiers, sealed fingerprint, original risk level, criterion status counts, changed-file counts by status, project check outcomes and counts of reported issues and unfinished items. The package omits project text, filenames, directories, Session data and credential fields. Downloading the package reads the selected delivery. Human decisions are recorded separately.

Register an npm project with `projectScript: "test"` or `"build"`. A new start must send the same `confirmedScript`. On submission the SDK runs that package script in the admitted directory, under the Session’s file policy and the shell executor’s deadline. The Host reserves the script once per delivery and compares the pre-execution code fingerprint with the sealed fingerprint. An unconfirmed result or a changed fingerprint requires an acceptance reason. The delivery stores the exit status or failure reason; captured command output stays outside the handoff.

An operator may also select a named package script, for example `projectScript: { manager: "pnpm", name: "verify:unit" }`. Both npm and pnpm accept script names beginning with a letter or digit and containing letters, digits, colons, dots, underscores or hyphens. Confirm the same manager and name at admission. The delivery retains the selected command. The exported coverage summary identifies a custom check as `project-script`. The SDK disables pnpm’s automatic dependency installation before running a check.

Projects registered with `checkTrackedDiff: true` run `git diff --check` on tracked changes from the confirmed baseline when the Host captures a delivery. The snapshot stores the outcome. An unavailable check, including a non-Git workspace, or a failed check requires an acceptance reason in the human review feedback. Untracked files remain visible in the inventory. Until an operator requests an assessment of a delivery sealed by the local SDK workflow, `deliveryDetail.modelReviewStatus` is `not-requested`. Earlier records without this field return `null`. The delivery detail and project handoff expose `validationResults` for the sealed fingerprint. Each result identifies the check and outcome. The Host records observation time and any exit code. A check outside Git or without a usable exit status includes the reason. Older deliveries carry only the outcome originally recorded.

The delivery detail and project handoff expose a `reference` with the project, task, delivery ID, version and snapshot fingerprint. Pass it to the operator-only `readDeliveryArtifact` with `kind: 'file'` and an inventory path, or `kind: 'validation'` and a recorded check name. A file comparison requires the original workspace to match the snapshot. A validation result retains its sealed observation after the workspace changes.

Use `reviewDelivery` with the current task version and the exact delivery ID, delivery version, requirements revision and snapshot. Acceptance requires matching code and requirements, plus a reason for each failed or unexecuted check. Returning a delivery records feedback for the next Run and keeps the original records. Retrying a committed equivalent review returns its receipt.

Use `exportHandoff` to share one project's task revisions, Run summaries, selected materials, deliveries and reviews. Use `exportBackup` after active execution has settled to download a versioned archive with a SHA-256 checksum. The archive stores Taskboard records, including Session references. It omits credentials, workspace files, raw tool output and Session log files. When admitting another Run, the Host captures the predecessor’s Run ID, Session ID, revision, input receipt, last observed event and sealed delivery reference (ID, version and snapshot fingerprint) in `previousCheckpoint`. For failed SDK turns, the Run stores a recognized failure code and an HTTP status when the SDK supplied one. Live dispatch and recovery project the same Session ending. Provider messages and request identifiers stay out of this summary. The Run summary and project handoff include the saved exit observation source when it belongs to this settled runtime. The project handoff includes this reference and the new Run’s own Session ID. Historical Runs without a saved checkpoint omit it.

`restoreBackup` accepts an archive only in an empty database. Before writing, the Host checks the checksum, format version and record associations. The Host matches each Run to its saved requirements revision and checks its ordered criteria for the authorized stage or task. Restored deliveries must cover those criteria. An accepted delivery needs its recorded waivers for failed or unexecuted checks, and a returned delivery needs human feedback. Queued Runs become canceled history. A Run canceled before launch keeps its history across repeated restores and has no missing Session to recover. Restoration launches no SDK or interactions. To continue a restored Run, place the original compatible Session files in their configured location and confirm the workspace. Restore a copy that meets the continuation checks described above or explicitly start a fresh Session. Restore checks that lease generations are unique across Runs and increase within each task. Recorded exit evidence must identify the runtime of a claimed Run. A new Session and a continued Session must reference the last claimed Run, including after a queued start was canceled. A continuation must retain the original Session, checkout and recorded SDK configuration. The Host matches each human decision to its original command and checks each Run’s return feedback against the last decision recorded before admission.

Host adapters construct the exclusive client with `createTaskRuntime`. It launches the `sdk` profile in the confirmed directory and loads the Taskboard permission patch after the selected Host patches. The SDK handshake requires approval, permission presets, sandbox policy, a sandbox provider and Session persistence. The patch selects the Run home’s `sessions` directory for JSONL persistence. Use `execution.patches` for absolute profile overlay paths and `execution.requestTimeoutMs` to bound the input acknowledgement. New Runs record a digest of the explicitly selected SDK patch files in load order. The Host checks the files during launch preparation and before admitting a continuation of that Session. If a file changes, start a fresh Run to use the updated deployment. Earlier records without a digest retain their saved route and path checks.

Project members sign in at `taskboard-team.html` on the local Web Host. Viewers read granted projects, requirements and discussion. Editors may also revise requirements and comment. The Host checks the current project grant and task version in the same transaction as each write and records the member’s identity. Conflicting edits return HTTP 409. Run control, approvals, delivery review, backups and account management require the Host operator.

The operator can replace a member key, revoke one project grant, or disable the account across projects. The database retains grants across Host restarts. Business backups preserve attributed activity and omit accounts, grants and key verifiers. Issue new memberships on the restored Host.

<a id="understand-the-implementation"></a>
## Understand the implementation

[The task domain](src/domain.ts) validates project and task records when storage opens. The [controller](src/index.ts) commits each task mutation, activity entry and command receipt in one SQLite transaction. The Host adapter binds a Run to its task, immutable input, Session, workspace and lease generation. Confirmed runtime exit releases that generation. Human decisions preserve the delivery version, snapshot and any waiver reasons. Version counts committed actions. Revision identifies a requirements snapshot.

The [execution store](src/execution.ts) saves queued Runs in commit order and returns the original command receipt on replay. Each queued Run reserves its task and selected Session and stores the confirmed directory or pinned worktree plan. The Host assigns an available lease to the oldest queued Run with accepted prerequisites and an available workspace in one SQLite transaction. After a claim, `prepareWorkspace` uses the stored plan and checks the observed directory, branch, and baseline. A waiting Run with no saved plan needs cancellation and a new confirmed request. Canceling a waiting Run preserves its history and releases its task reservation and any fresh Session reservation. Existing databases without a queue record start with an empty queue.

With `execution.dispatch` enabled, the Host claims the queue on startup and after admission, human review, cancellation or stop. It checks the saved route and workspace before starting the SDK. The dispatcher records a failed preparation and releases the slot when it never started the Run process. After initialization, `submitInput` records the attempt and first possible Session event sequence before invoking `session/prompt`. When the original SDK reply is unavailable, the Host looks for the matching inbox message after that sequence in the bound Session. A restarted Host reads the persisted Session after verifying the old process scope has exited, and records the observed receipt. It attributes an ending only to the turn that claimed that inbox entry. A canceled or unclaimed entry has no recovered turn outcome. A missing or incompatible log leaves unconfirmed input visible in the Run history. The launcher sends each saved input once, and a receipt that arrives after a confirmed stop goes into the original Run’s history. SDK processes receive a scrubbed parent environment plus the entries explicitly assigned in `execution.env`.

After the turn that claimed the Run’s acknowledged input ends, the Host shuts down the SDK and waits for its complete process scope to empty. For a successful turn with a submitted delivery, it then observes the workspace and commits the delivery, reviewable task state and lease release together. A finished Run without a delivery leaves its task blocked. Use `recheckRunStop` if the Host could not confirm shutdown during finalization.

`watchChanges` sends a notification on connection and after persisted Taskboard changes. Browsers refresh their selected view from the authenticated read methods. A reconnect reads the current state before listening for further changes.

<a id="model-experience"></a>
## Model Experience

### Task snapshot input

#### What the model sees

When dispatch is enabled, the SDK receives one user message through `session/prompt` containing the saved title, goal, optional constraints and risk level, acceptance criteria, return feedback and selected context. A selected history excerpt carries its source position, omitted-text counts and the instruction to use it only as background. The SDK logs the message in the Run’s Session. The runtime advertises `ask_user_question`, `taskboard_read`, `taskboard_update` and `taskboard_submit_delivery`. The read tool returns the confirmed requirements and current task version. The update tool records progress, comments and blockers. The delivery tool submits evidence for each original criterion. The Host binds each invocation to its owning Run and replays duplicate writes by tool call identity. Human acceptance is an operator command.

#### Token effect

The user message consumes input tokens for its saved text and field names. The model request includes the four tool schemas.

#### KV Cache effect

The controller contributes no model request prefix.

## Known Limitations and Deferred Work

- The shipped Web profile leaves dispatch disabled. Automatic process-scope reconciliation requires saved ownership evidence and either a Windows installation that launched the Run or a macOS graphical login.

<a id="dev-note"></a>
### Dev Note

The task row contains its requirements snapshots and activity. The controller owns those records in one storage domain. No invariant companion is published because the controller reads its authoritative state directly from SQLite.
