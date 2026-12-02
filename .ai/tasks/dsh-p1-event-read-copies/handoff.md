---
schema_version: 1
task_id: dsh-p1-event-read-copies
state: HANDOFF_READY
active_agent: null
previous_agent: Codex
branch: codely_bridge
tested_code_commit: null
updated_at: "2026-12-01T12:15:16+08:00"
---

# 单条事件、查询和追踪的复制开销

事件窗口只复制要返回的事件。元数据列表、文本筛选和追踪借用同一日志投影，输出由新值组成。6000 条本机合成日志的七事件热读为 13.394 → 0.054 ms；四类操作的归一化输出一致。冷读取仍读取完整的已存日志。[基线](evidence/baseline.json)与[复测](evidence/final.json)。

222 项查询与引用测试、273 项下游测试、4 项正式构建浏览器测试、3 项离线快照、20 项文档快速检查及定向 lint 通过。独立安装证据属于此前的工作台与 SDK 构建。最后这项查询优化通过了正式构建与浏览器复验。修改留在工作区，已释放写入权。架构、共享流程和长期知识无需更新。
