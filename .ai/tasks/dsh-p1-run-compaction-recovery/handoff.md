---
schema_version: 1
task_id: dsh-p1-run-compaction-recovery
state: HANDOFF_READY
active_agent: null
previous_agent: Codex
branch: codely_bridge
tested_code_commit: null
updated_at: "2026-12-01T12:05:58+08:00"
---

# SDK Run 上下文溢出后的续接

正式 SDK 收到环回模型的上下文溢出后，使用压缩摘要和当前材料重试。原 Run 的记录、回执、事件位置、启动授权与完整 TaskSpec 保持一致。Web Host 重启后，另一次显式授权复用原 Session，继续收到压缩摘要并产生自己的回执；切换到隔离目录的 Run 只接收自己的材料。

4 项 Web 测试、隔离安装的 4 项 SDK 场景、3 项离线快照、20 项文档快速检查、定向 lint 和夹具语法通过。[安装结果与指纹](evidence/local.json)。改动保留于工作区，已释放写入权。架构、共享流程、长期知识无需更新。
