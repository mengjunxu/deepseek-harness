---
schema_version: 1
task_id: dsh-p1-taskboard-codely-resume
state: HANDOFF_READY
active_agent: null
previous_agent: Codex
tested_code_commit: null
updated_at: "2026-11-29T00:50:27+08:00"
branch: codely_bridge
---

# 工作台 Codely 续接

工作台将每次操作者确认的 Codely 授权、执行目录及原生历史回执绑定到 SQLite 的 Run 记录。再次派发时，Host 根据同一任务的前序 Run 读取位置，SDK 对原目录和完整历史进行核对。SDK 回执写入有效租约后才能提交交付。

在 macOS 临时项目的真实 Chromium 和 Web/SDK 中，操作者退回首次交付，重新勾选保存对话并选择继续原会话。Codely 的下一次模型输入依次包含首轮提问、原答复及退回反馈。第二次 Run 的会话 ID 相同、摘要已更新；重启后仍有两份交付，人工决定只有首轮退回。浏览器已重新打开第二份交付的验收窗口。独立备份副本中的无效回执未产生新的模型请求或交付。测试使用回环模型，运行结束清理临时项目。[结果](evidence/local.json)与[复测命令](log.md)。

改动位于工作台控制器、SDK 配置补丁、客户端、浏览器夹具与 SDK 快照校验。已同步主实施计划与工程进度。沿用既有 SQLite Run 记录与原生历史核对策略，无需变更架构、共享流程或长期记忆。本步与前序 ACP 适配器及跨任务凭据验收一并提交。跨设备恢复、参考机 G2 及草稿 PR 沿用原安排。
