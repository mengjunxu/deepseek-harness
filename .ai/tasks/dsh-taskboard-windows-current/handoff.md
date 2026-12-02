---
schema_version: 1
task_id: dsh-taskboard-windows-current
state: DONE
active_agent: null
branch: codely_bridge
updated_at: "2026-12-03T00:35:02+08:00"
---

# 当前工作台 Windows 验收

Windows x64 上从锁定依赖构建通过。Host 与 Session 定向组 158 项、认证 Web 17 项及四项停止和权限探针通过。浏览器覆盖项目记忆、续接输入预览、断线回补、团队授权和撤权。[构建标识与 Windows 接收端回执](../dsh-tboard-11/evidence/windows-team-receiver.json)记录了与 Mac 来源一致的团队测试归档。分步命令见[验证日志](log.md)。

Web 文件有 25 项沿用 macOS 条件。Windows 继续保留无法确认进程范围的目录租约。项目记忆和输入预览的文字测试使用测试夹具模拟空工具范围，SDK 与 Session 通过真实进程运行。三个 SDK 回放的 Session 比对均已通过，随后在工具清单比对中发现 Windows `pwsh` 与 macOS/Linux `bash` 的预期差异。快照工具清单仍按现有 macOS/Linux 通道验收。

后续 P2-03、P2-06、P2-07 已完成本地验收，P2-04 完成重启后的 Session 回执核对。[最终构建与验证](evidence/final.json)记录 Windows Web 20 项、Host 与 Session 160 项，以及独立 WSL SDK 回放 4 项。最新 Web 整组复验通过。

Windows 自动进程范围对账、G2 参考 Mac 性能、远程节点和人工验收后的私有业务备份跨设备复核仍待完成。共享架构、Memory 和流程无需更新。验收和变更保存在本地 Git。无关的 `.codely-cli/settings.json` 改动留在工作区。
