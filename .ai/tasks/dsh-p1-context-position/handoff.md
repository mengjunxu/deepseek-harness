---
schema_version: 1
task_id: dsh-p1-context-position
state: HANDOFF_READY
active_agent: null
previous_agent: Codex
branch: codely_bridge
tested_code_commit: null
updated_at: "2026-11-30T23:55:31+08:00"
---

# 按已保存位置重建 Session 上下文

Session 查询的 `readSurface` 接受保存的事件序号并按该前缀折叠。两次后续替换不会改变较早位置的读取结果。实时与持久化来源均通过，越界拒绝，空位置和继承事件计数可复核。[验证](evidence/local.json)。

本步更新查询服务和双语契约。20 项文档快速检查及 42 项 doc-sync 均通过。暂存区为空，修改在 codely_bridge 工作区。架构、共享流程和长期知识无需更新。下一项验证重启对账是否只使用实际领取本次输入的轮次结束状态。
