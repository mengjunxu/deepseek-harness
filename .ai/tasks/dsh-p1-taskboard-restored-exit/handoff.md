---
schema_version: 1
task_id: dsh-p1-taskboard-restored-exit
state: HANDOFF_READY
active_agent: null
previous_agent: Codex
branch: codely_bridge
tested_code_commit: null
updated_at: "2026-11-29T18:00:44+08:00"
---

# 恢复时核对退出证据

跨 Run 复制退出证据、在排队 Run 上伪造退出证据、重复全局代次和颠倒前后代次的备份均被拒绝，空数据库未被写入。正常备份可重复恢复，没有可选退出证据的旧 Run 仍可导入。恢复不会启动 SDK。见[验证命令](log.md)。

工作树尚未提交。参考机 G2、跨设备恢复与草稿 PR 继续待验。
