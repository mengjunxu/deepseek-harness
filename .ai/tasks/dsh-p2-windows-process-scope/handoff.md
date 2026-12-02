---
schema_version: 1
task_id: dsh-p2-windows-process-scope
state: DONE
active_agent: null
branch: codely_bridge
updated_at: "2026-12-03T01:38:39+08:00"
---

# Windows 进程范围对账

Windows Host 在启动 SDK 前保存命名 Job 标识。Job 外的独立观察进程持有查询和终止句柄，在原 Host 退出后结束剩余成员，并等到 Job 活动计数归零后写入 SDK 私有目录。重启对账需同时看到有效退出凭据和原 Job 消失，再用[原 Session 核对](../dsh-p2-run-input-reconciliation/handoff.md)回补回执并推进队列。

Windows 11 x64 上，原 Host 活着时第二个 Host 保留其租约。强制结束原 Host 后，SDK 与 PowerShell 都退出，重启 Host 从原 Session 回补丢失的回执，未重复派发原输入，队列只继续一次。无 Job 标识、其他 Windows 安装标识和缺退出凭据三种情况都保留租约。[实机证据](evidence/windows-pc.json)记录了 24 项 Web、286 项定向测试和最终构建的 6 项复跑。验证范围是 Web Host 重启。Host 和观察进程同时丢失时，无有效退出凭据则继续保留租约。

交接、实现和证据随 `codely_bridge` 分支同步。Mac 接手时，从 `origin/codely_bridge` 拉取后核对本文件和实机证据。架构和 Memory 已记录 Windows 恢复依据，WORKFLOW 无需更新。macOS 与远程节点暂缓。恢复 Mac 验收时，可在构建后运行 `node apps/web/tests/fixtures/taskboard-smoke.mjs --host-crash-lost-receipt`。
