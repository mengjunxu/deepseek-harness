---
schema_version: 1
task_id: dsh-p1-context-position-metadata
status: DONE
---

# 历史表层的上下文位置记录

P1-06 / FR-MEM-03。读取指定 Session 位置时，返回同一前缀内最近的已记录模型上下文以及表层替换代次。保留无路由记录的旧会话，并验证后续模型切换和压缩不会改变旧位置。
