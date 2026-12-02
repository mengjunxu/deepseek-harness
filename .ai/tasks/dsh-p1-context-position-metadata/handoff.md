---
schema_version: 1
task_id: dsh-p1-context-position-metadata
state: HANDOFF_READY
active_agent: null
previous_agent: Codex
branch: codely_bridge
tested_code_commit: null
updated_at: "2026-12-01T11:51:40+08:00"
---

# 历史表层的上下文位置记录

`readSurface` 返回同一日志前缀内的最近 `request/context` 事件与位置替换次数。后续模型切换和替换不会改变旧位置的返回值。无记录的旧日志返回空值。结果独立于底层日志。无需改变 Session 存储版本。

222 项包测试、6 项浏览器测试、2 项离线快照、42 项 doc-sync、查询和引用类型检查、定向构建及 lint 通过。6000 条合成消息时引用输出和提示词摘要继续一致。[验证与构建指纹](evidence/local.json)。工作区保留修改，写入权已释放。通用 ContextBuilder 待贯通。
