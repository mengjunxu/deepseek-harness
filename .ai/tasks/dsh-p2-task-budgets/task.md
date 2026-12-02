---
schema_version: 1
task_id: dsh-p2-task-budgets
status: DONE
---

# P2-06 Task 调用和修复预算

按 Task 限制明确授权的修复 Run。配置 SDK 请求预算后，同一 Task 的多个 Run 沿用一个 SQLite 预算。Windows 实机已验证重启后额度保持、耗尽时拒绝派发、其他 Task 独立。
