---
schema_version: 1
task_id: dsh-p1-taskboard-sdk-failure
state: HANDOFF_READY
active_agent: null
previous_agent: Codex
branch: codely_bridge
tested_code_commit: null
updated_at: "2026-11-29T18:15:46+08:00"
---

# SDK 失败原因

工作台保存 SDK 已识别的失败类别，提供方有结构化 HTTP 状态时一同保存。未识别的错误记作 UNKNOWN。失败原因可在当前及历史 Run 查看并随备份、项目交接保留。OpenAI 认证错误已在 Chromium 的历史中核对。

新 Host 在没有实时失败通知的情况下，从原 SDK Session 读回 INVALID_REQUEST 和 HTTP 400，保留首次回执，直到显式重试才再次请求模型。回环端点、独立安装和写入范围见[结果与包指纹](evidence/local.json)。工作树尚未提交。
