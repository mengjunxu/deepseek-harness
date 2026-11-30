---
schema_version: 1
task_id: dsh-p1-run-recovery-turn
state: HANDOFF_READY
active_agent: null
previous_agent: Codex
branch: codely_bridge
tested_code_commit: null
updated_at: "2026-11-30T23:59:04+08:00"
---

# Host 重启后按输入确认 SDK 轮次结果

Host 从原 JSONL 读到回执后，跟踪其收件队列位置，并按实际领取该消息的轮次归属结束。更早完成的轮次、排队中的输入和被取消的输入均有回归测试。真实 Web/SDK 的失败恢复、丢回执、进程范围退出及 Session 续接通过。[验收](evidence/local.json)。

本轮实现、测试和说明留在工作区。暂存区为空，个人配置属于用户。无需更新架构、共享流程或长期知识。Codex 已释放本任务写入权。下一项验证实时 SDK 观察是否会用到其他轮次的结束通知。
