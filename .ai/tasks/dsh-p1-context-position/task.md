---
schema_version: 1
task_id: dsh-p1-context-position
status: DONE
---

# 按已保存位置重建 Session 上下文

P1-06 / FR-MEM-03 的读取基础。用 Session ID 和已记录的事件位置重建当时的有序表层事件。验证后续上下文压缩不会改变早期回读结果，查不到指定位置时明确失败。
