---
description: "Use the native Web Taskboard for projects, requirements and task activity."
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-taskboard

English | [中文](README.zh.md)

## Summary

The Web Taskboard lists projects and tasks in a native main panel. Use it to register a directory, edit requirements and acceptance criteria, or inspect a task’s activity.

## Table of Contents

- [Use this package](#use-this-package)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)

<a id="use-this-package"></a>
## Use this package

Open **Taskboard** from the Web sidebar. Add a project using an absolute directory or the directory picker. Switch between a board and list, search tasks and filter by state. Drag cards to reorder them or move eligible cards to **To do**. The start dialog shows the SDK provider and model. Choose Codex or Codely when the deployment offers it. The native selection is recorded in the Run’s start authorization. If either changes before you queue the Run, reopen the dialog to confirm the updated settings. The Run history shows the saved selection. For a failed SDK turn, check the failure category and any HTTP status in the Run history before retrying. It also shows each Run’s ending and the Host’s recorded exit observation. If the working directory changes before admission, choose **Check folder again** and review the result before queuing. Reopen the dialog if the task version changes. The previous Run checkpoint shows the previous working directory and the executor recorded in its authorization. Open **Previous runs** to check the interrupted Run after another executor takes over. Choose **Saved input** on a current or previous Run to inspect its original instructions, feedback and file contents. The dialog also shows that Run’s Session ID, input receipt and last observed event. It indicates when a restored backup omitted the original Session files. Set **Risk level** when creating or editing a task. The start dialog and saved Run input show the level for that revision. Use **Constraints** when creating or editing a task to record limits on the work. The task detail shows current and previous constraints alongside the requirements history and comments. Expand **Previous run checkpoint** when starting another Run or reading its saved input to see the source Run, Session, requirements revision, input receipt and last observed event. If the source Run sealed a delivery, its reference includes the ID, version and snapshot fingerprint. In **Saved input**, open **Start authorization** to see the executor, route selection, authorized scope, time and command ID. Choose **Quick task · v1** to run directly, or **Standard task · v1** to enter optional steps in execution order. The start dialog and saved input show the workflow selected for that revision.

Expand **Native tool activity** on a current or previous Run to see counts reported by its executor. An empty summary means the adapter observed no tool or permission events. A settled Codely Run can show unknown token counts here even when its activity summary is unavailable.

In **Native tool activity**, view the executor’s input, output and total token counts for the selected Run. The source can be Codex, ACP or a verified Codely session journal. To use the Codely journal, enable conversation saving for that Run. Missing or ambiguous usage appears as unknown.

For a fresh Codex run, select **Save this Codex conversation on this device** to keep its native history. Expand **Native tool activity** to see the thread and completed turn IDs. To continue, select Codex again, enable conversation saving, choose **Continue previous session**, confirm the original directory and queue the Run.

For Codely, select **Save this Codely conversation on this device** when starting the Run. **Native tool activity** shows the native session ID and verified history digest. After returning a delivery, select Codely and check the box again to enable **Continue previous session**. The next delivery returns to **In review** for a new decision. To switch executors after a return, choose the other executor and start a fresh Run. Its saved input includes the return feedback and the preceding delivery reference. Under **Execution settings**, choose **Default executor in this browser** to preselect an executor for future tasks. You can override it for one Run. If the deployment no longer offers your preference, select an available executor before queueing.

Select **Milestone plan · v1** and enter one stage goal per line. Confirm the stage shown in **Start run**. **Accept stage** opens the next stage for a separate start. Returning a stage allows another attempt at its goal. Select **Accept delivery** on the final stage to complete the task.

Choose **SDK request usage** on the current Run or under **Previous runs** to inspect its settled requests, serving route and token counts. The deployment must [enable SDK accounting](../../api/taskboard-controller/README.md#inspect-sdk-request-usage) for these records to be written. If the original Session or Run evidence is unavailable, the dialog reports that it could not verify usage.

Open **Project memory** to save background shared by tasks in the selected project. In **Start run**, preview the current revision and choose **Include this project memory** to send it with that Run. If the revision changes, reopen the start dialog. **Saved input** retains the text and revision selected at admission. Business backups include project memory and saved Run copies.

Expand **New SDK input** in **Start run** to inspect task requirements, feedback and selected context. The byte count is for the new message and is saved with the Run. If it exceeds the selected model route’s budget, choose less context or shorten the task. The same dialog shows the predecessor checkpoint. **Continue previous session** also reloads that Session’s history through the SDK.

If the preceding Run sealed a delivery, expand **Delivery references** in the SDK start dialog. Select the files and checks to cite, then confirm the selection under **New SDK input**. **Saved input** shows the chosen references and their delivery version.

**Saved input** shows **Plan revision** for a Run with an explicit workflow. Use that revision to locate the workflow originally selected for the Run in the task’s requirements history.

After restarting the Host, open a Run’s **Saved input** and select **Check Session receipt**. A matching entry shows its receipt ID and turn ending when available. Use the Run’s separate status to see whether it still holds its workspace.

For a fresh SDK Session, select **Include text from the previous run** to cite a verified earlier position as text. Expand **Previous run history** inside the preview to inspect the retained messages and omissions. The selection starts unchecked on each Run. If the source files are missing, restore them or clear the selection. A queued Run retains its approved excerpt in **Saved input** and in business backups.

**Download task specification** saves the selected Run’s requirements, file contents, execution folder, baseline commit and recorded authorization as JSON.

After restoring a backup, choose **Continue previous session** to use the original SDK Session files. To start a fresh Session, choose **Original folder** or **New worktree**, select the materials for this Run and confirm. The earlier Run stays in the task history.

Enable **Check tracked Git changes before delivery** when registering a project to see the Host check beside each delivery. If the check fails or cannot run, enter a reason before accepting. The delivery page shows whether the Host requested a model review. The human decision appears separately after submission.

When registering an npm project, choose its **Project validation script**. The start dialog shows the script. The SDK runs it on delivery submission. The review page shows its result and exit code when available. Enter a reason to accept a failed or unconfirmed check.

To validate a named package script, choose **Custom npm script** or **Custom pnpm script** when registering the project. Enter the script name from package.json and confirm the displayed command when starting the Run.

Select a **To do** task to confirm a folder and queue a Run. **Execution settings** shows the configured SDK route. The Run section shows progress, connection state and stop controls. **Needs your response** opens the task whose Run is awaiting an answer or tool approval.

The start dialog shows the task repair limit and, for the SDK executor, the task request limit. Each configured total shows used and remaining counts. Reopen the dialog to refresh them.

Open **Task relationships** in a task’s detail to choose its parent and prerequisites. To run once after the prerequisites are accepted, select **New worktree**, check the single-run authorization and queue the Run. Cancel it from the Run section while it is waiting.

Open a delivery to inspect its verification evidence and file changes. A reviewed delivery shows the human decision and its time, feedback and waiver reasons. Accept a delivery after recording any required waiver reasons, or return it with feedback for the next Run. Dragging a reviewable task into **Done** opens its delivery review. Project checks show their status, observation time, and exit code or reason when available. Select **Download review summary** for a local JSON file containing evidence counts, reported risk and project check outcomes for that delivery. When the Host offers a review model, **Request model review** sends that summary to the displayed route. The delivery page shows each attempt and the returned assessment. The operator can still accept or return the delivery.

Select **Draft return feedback from this assessment** to edit the suggestion. **Return for changes** moves the task to To do. Use **Start run** to authorize one repair and review its new delivery.

Open **Backup & restore** to export the selected project or download a Taskboard backup once active Runs have exited. In an empty Taskboard, choose the backup file and select **Restore backup**. The result shows how many Session logs were omitted and how many waiting Runs were canceled.

Open **Team access** for the selected project, enter the account name and choose its initial role. Copy the issued key while the dialog is open. Members open **Open member sign-in** in their own browser session and paste the key. After an edit conflict, copy any draft you want to keep, refresh the task and reapply your change. Use the account’s role selector to grant access to another project or remove access to the selected one.

<a id="model-experience"></a>
## Model Experience

None, as the Taskboard panel displays records and sends operator commands to the [Taskboard controller](../../api/taskboard-controller/README.md).

#### KV Cache effect

The browser panel does not add model request content.

## Known Limitations and Deferred Work

- The execution settings show the deployment’s SDK route. Live model and permission checks take place at Run startup.

<a id="dev-note"></a>
### Dev Note

This package registers the existing sidebar and main slots. Its projection reads the Taskboard Remote API. No invariant companion is published because the client has no independent authoritative task state.
