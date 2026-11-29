---
schema_version: 1
task_id: dsh-p1-taskboard-stale-stop
state: HANDOFF_READY
active_agent: null
previous_agent: Codex
branch: codely_bridge
tested_code_commit: null
updated_at: "2026-11-29T18:01:45+08:00"
---

# 旧停止命令隔离

源码版 Chromium 的 Codex→Codely、Codely→Codex 均已验收。后继执行器收到模型请求后保持运行，在此期间重放前序停止和重新检查原 Run 均保持任务记录不变。用新命令强停旧 Run、把原命令改投新 Run 均被拒绝。后继租约在释放模型回包前仍阻止导出。后继正常交付，重启后保留唯一的待验收交付。

[执行记录](log.md)。工作树尚未提交。
