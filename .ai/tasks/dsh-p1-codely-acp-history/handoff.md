---
schema_version: 1
task_id: dsh-p1-codely-acp-history
state: HANDOFF_READY
active_agent: null
previous_agent: Codex
tested_code_commit: null
updated_at: "2026-11-29T00:34:08+08:00"
branch: codely_bridge
---

# Codely ACP 历史回执

部署启用 `codelyHistory` 后，宿主可按单次文本请求留存 Codely 对话。执行进程退出后，独立核验进程打开同一会话并检查已保存的问答，返回会话 ID 与工作目录、有序历史共同计算的摘要。续接进程核对原位置后才发送新输入。核验失败或取消时不返回新回执。

本机已通过两个真实执行进程完成同一会话的两轮问答，总计两次回环模型调用。四种失败对照都在派发前拒绝。用户消息、模型回复、目录、会话 ID 及令牌均不写入验收结果。[结果](evidence/local.json)及[复测记录](log.md)可供接手核对。

P1-07 的按 Run 授权、SQLite 回执与退回再交付已在[工作台续接验收](../dsh-p1-taskboard-codely-resume/handoff.md)完成。适配器、工作台及[跨任务凭据验收](../dsh-p1-taskboard-shared-openai-credential/handoff.md)一并提交。跨设备恢复、G2 参考机及草稿 PR 仍待验。
