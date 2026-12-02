---
schema_version: 1
task_id: dsh-p2-project-memory
state: HANDOFF_READY
active_agent: null
previous_agent: Codex
branch: codely_bridge
tested_code_commit: null
updated_at: "2026-12-02T16:56:47+08:00"
---

# 工作台项目记忆的第一条链路

操作者可以为项目保存一份记忆，在每次 Run 的启动窗口选入预览的版本。Host 在事务中复核版本，入队后的 Run 保留确认时的文本。已保存的输入和业务备份可查回该文本。长会话续接仍携带原会话历史。

本轮控制器 43 项、构建后工作台专项 4 项、SDK 回放 3 项通过。最终官方构建再次通过项目记忆端到端场景，42 项文档门禁通过。工作台验收使用本机环回端点核对正式 SDK 发出的请求。[本机验收和产物指纹](evidence/local.json)。

产品改动在工作台控制器、客户端、测试和对应文档。分支领先远端四次提交，本轮改动和继承的修改仍在工作区。架构、共享流程与长期知识无需更新，已释放写入权。P2-01 和 P2-02 的剩余范围按[主实施计划](../../../docs/workflows/DSH_IMPLEMENTATION_PLAN.zh.md)推进。下一步复用 Chat 的引用预算能力，将 Run 历史、材料与检查点纳入统一预览。
