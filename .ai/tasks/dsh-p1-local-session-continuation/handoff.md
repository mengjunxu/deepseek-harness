---
schema_version: 1
task_id: dsh-p1-local-session-continuation
state: HANDOFF_READY
active_agent: null
previous_agent: Codex
branch: codely_bridge
tested_code_commit: null
updated_at: "2026-11-30T23:43:22+08:00"
---

# 本机 SDK Session 续接位置核验

普通 SDK Run 使用原业务数据库时，曾接受同名但缺少最后已观察事件的 Session 副本。现在 Host 在受理与启动前都核对原 Session 的已知位置和输入回执。真实 Web/SDK 回归确认缺失和落后的本机日志不生成 Run，复原完整副本后接在原 Session 上，换工作目录仍开启新 Session。恢复归档时的旧副本、错误输入、排队后替换和输入不确定回归也通过。[验证数据](evidence/local.json)。

本步涉及 Taskboard 控制器及 Web 续接夹具。修改保留在 codely_bridge 工作区。现有架构、共享流程和长期知识无需更新。Codex 已释放本任务写入权，下一步检查 Chat 引用上下文是否始终使用最终路由的预算。
