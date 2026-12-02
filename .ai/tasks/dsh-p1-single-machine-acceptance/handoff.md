---
schema_version: 1
task_id: dsh-p1-single-machine-acceptance
state: HANDOFF_READY
active_agent: null
previous_agent: Codex
branch: codely_bridge
tested_code_commit: null
updated_at: "2026-12-01T16:32:26+08:00"
---

# 单机工作台完整链路复验

macOS arm64 当前构建的工作台端到端专项 40 项全通过。验证覆盖创建和授权、SDK 接收输入、工具审批、交付退回、再次授权和人工接受、进程退出后继续队列、SQLite 重启和恢复。当前 323 份 DSH 包与已核对指纹的 vendor/native 包组成四次独立安装，复验 9 项。Codely 原会话续接和历史被更改时拒绝发送亦单独验证通过。[本机结果](evidence/local.json)和[包集指纹](evidence/artifacts.json)。

本轮复验使用环回模型。真实 OpenAI gpt-5.4-mini 的失败重试、编码、退回、再次验收和重启读回沿用 [TBOARD-09 真实编码验收](../dsh-tboard-09/acceptance.md)。8 核 16 GB 参考 Mac 的 G2 性能、跨设备、远程执行节点与草稿 PR 按约定待验。

本轮未发现需要修改产品代码的问题。更新主实施计划和证据索引，20 项文档检查通过。本地分支领先远端四次提交，工作区修改保留。架构、共享流程与长期知识无需更新，已释放写入权。后续功能归主计划 V1–V2，包括项目记忆与通用上下文预算、工件引用、任务预算、计划修订和跨设备执行。
