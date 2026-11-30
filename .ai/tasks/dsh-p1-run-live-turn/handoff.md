---
schema_version: 1
task_id: dsh-p1-run-live-turn
state: HANDOFF_READY
active_agent: null
previous_agent: Codex
branch: codely_bridge
tested_code_commit: null
updated_at: "2026-12-01T00:06:28+08:00"
---

# 实时 SDK 轮次结果与 Run 回执匹配

Host 按已确认输入的回执及实际领取它的 SDK 轮次决定何时结束 Run。实时事件和重启恢复共用收件队列归属逻辑。正式 SDK 上先完成一条独立输入，再让目标输入产生 HTTP 400。旧实现把前一轮记为完成，最终构建记录目标轮次的 `INVALID_REQUEST`（400）并正常收尾。[验收数据](evidence/local.json)。

最终构建的 9 项 Web/SDK 回归、Codely 续接验收、2 项离线快照和 20 项文档快速检查通过。定向 TypeScript、构建、lint 和语法检查通过。测试使用真实 SDK 与环回模型端点。

按操作者要求本步骤结束后暂停，已释放写入权。Taskboard 控制器、Web 验收夹具、双语计划和本轮交接记录随本次本地提交保存在 `codely_bridge`。当前 Codex 周额度余 85%。架构、共享流程和长期知识无需更新。

恢复后可按 P1-13 生成当前工作树的独立安装包，复验原生双向接手与恢复。最终构建的打包验收、草稿 PR、跨设备恢复和 8 核 16GB Mac 的 G2 性能复测待办。
