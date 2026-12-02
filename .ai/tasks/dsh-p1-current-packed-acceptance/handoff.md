---
schema_version: 1
task_id: dsh-p1-current-packed-acceptance
state: HANDOFF_READY
active_agent: null
previous_agent: Codex
branch: codely_bridge
tested_code_commit: null
updated_at: "2026-12-01T11:22:49+08:00"
---

# P1-13 最新独立安装包验收

macOS arm64 的 0.1.7-rc.2 正式构建和 334 个本地包通过检查。四个独立 npm 安装的 9 项验收均通过。覆盖 Codex/Codely 双向接手、前序记录检查、重新授权、人工验收与重启、原 Session 核验、SDK 回执和异常恢复。[验收结果](evidence/local.json)与[包集指纹](evidence/artifacts.json)。

更新了发布验证脚本、双语开发文档与主计划。20 项文档快速检查及定向 lint 通过。改动留在本地，已释放本任务写入权。架构、共享流程与长期知识无需更新。P1-13 保持 PARTIAL，G2 参考机性能、跨设备恢复和草稿 PR 继续待验。
