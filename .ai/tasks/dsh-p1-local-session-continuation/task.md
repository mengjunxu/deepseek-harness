---
schema_version: 1
task_id: dsh-p1-local-session-continuation
status: DONE
---

# 本机 SDK Session 续接位置核验

P1-06。普通 SDK Run 和恢复归档后的 Run 均按原回执、最后已知位置核对同名 Session。缺失或落后的 Session 在新 Run 入队之前拒绝。完整 Session 仍可显式续接，排队期间替换由 Host 在启动前再次拦住。
