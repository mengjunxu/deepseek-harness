---
schema_version: 1
task_id: dsh-p1-current-surface-read
state: HANDOFF_READY
active_agent: null
previous_agent: Codex
branch: codely_bridge
tested_code_commit: null
updated_at: "2026-12-01T11:44:56+08:00"
---

# 当前 Session 表层读取的复制开销

查询在同步投影时借用选中的日志，只复制表层返回的事件与头部。读取当前表层使用原有折叠校验，事件追踪才构造分类。6000 条合成消息下，最新表层读取中位数 32.887 → 18.014 ms，完整引用准备 41.450 → 27.035 ms。24、1800、6000 条三组输出摘要、提示词摘要和裁剪统计一致。[基线](evidence/baseline.json)和[复测](evidence/final.json)。

222 项包测试、6 项浏览器测试、2 项离线快照、20 项文档快速检查及定向构建和 lint 通过。冷源仍加载完整的已存日志。改动保留在工作区，释放本任务写入权。架构、共享流程和长期知识无需更新。
