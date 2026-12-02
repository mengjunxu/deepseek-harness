---
schema_version: 1
task_id: dsh-p1-run-compaction-recovery
status: DONE
---

# SDK Run 上下文溢出后的续接

P1-06 / FR-MEM-03。正式 Web/SDK 使用环回模型复现续接中的上下文溢出，验证真实压缩和重试。比较原 Run 保存的位置、输入、回执及后续 Run 的输入，确保恢复按两次独立授权执行。
