---
schema_version: 1
task_id: dsh-p1-fork-history-isolation
state: HANDOFF_READY
active_agent: null
previous_agent: Codex
branch: codely_bridge
tested_code_commit: null
updated_at: "2026-12-01T11:46:55+08:00"
---

# Session 分叉的历史和执行隔离

冷会话从已记录的工具调用分叉后保持未加载，磁盘日志保持一致。子会话的旧工具结果按实际阶段标记，只有用户在子会话发送的后续轮次执行。实时父会话可以独立结束自己的轮次。硬退出用例验证请求先入日志，结果未知的工具留下未知结果记录。

4 项 Web 测试、41 项 Host 与检查点单元测试、2 项子进程硬退出测试及定向 lint 通过。[测试源差异](evidence/tested-diff.sha256)。此证据覆盖 DSH 内部分叉与检查点。外部会话导入待验。工作区修改保留，写入权已释放。
