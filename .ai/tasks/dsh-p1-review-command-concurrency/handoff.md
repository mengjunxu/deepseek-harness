---
schema_version: 1
task_id: dsh-p1-review-command-concurrency
state: HANDOFF_READY
active_agent: null
previous_agent: Codex
branch: codely_bridge
tested_code_commit: null
updated_at: "2026-12-01T11:54:18+08:00"
---

# 人工验收的重复与过时命令

真实 Web Host 收到两份相同的人工接受请求时，返回同一回执。只有一项决定与一条关联活动持久化。使用旧版本和不同命令 ID 的退回被拒绝，已接受状态保持。浏览器恢复业务备份后，仍可核对已接受的历史。

2 项 Web 测试、2 项离线快照、夹具语法以及 20 项文档快速检查通过。[测试源差异](evidence/tested-diff.sha256)。改动留在工作区，已释放写入权。架构、共享流程及长期知识无需修改。下一步重新打包当前实现并在隔离安装中复验。
