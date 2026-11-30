---
schema_version: 1
task_id: dsh-p1-chat-context-route
state: HANDOFF_READY
active_agent: null
previous_agent: Codex
branch: codely_bridge
tested_code_commit: null
updated_at: "2026-11-30T23:49:19+08:00"
---

# Chat 引用上下文的模型预算

引用预算读取系统提示组装返回的最终模型。路由改写位于引用插件外层时，较小与较大模型之间切换会重新计算预览。作用域继续隔离，诊断组装不覆盖目标 agent 的路由。142 项单元及组合测试、4 项离线快照和文档快速检查通过。完整文档检查发现两处生成物过期，重生成后两项定向复核通过。[验收数据](evidence/local.json)。

本轮改动包含系统提示通知、引用插件、目录和计划，均留在 codely_bridge 工作区。无需更新 Architecture、Memory 或 WORKFLOW。Codex 已释放本任务写入权。下一阶段增加按已有事件位置重建历史上下文的读取能力。
