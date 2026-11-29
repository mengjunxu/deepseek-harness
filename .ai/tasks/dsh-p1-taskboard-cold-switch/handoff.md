---
schema_version: 1
task_id: dsh-p1-taskboard-cold-switch
state: HANDOFF_READY
active_agent: null
previous_agent: Codex
branch: codely_bridge
tested_code_commit: null
updated_at: "2026-11-29T18:17:49+08:00"
---

# 两次授权之间重启 Host

已在 macOS 源码版双向验证。原生执行停止后关闭 Host，使用同一 SQLite 文件重新启动。备份业务数据与关闭前一致，任务保持阻塞、队列为空、后继未收到请求。操作者从阻塞列重新计划并授权另一执行器后，原目录的租约代次从 1 增至 2。重启后第二次交付仍待人工验收。见[执行记录](log.md)。
