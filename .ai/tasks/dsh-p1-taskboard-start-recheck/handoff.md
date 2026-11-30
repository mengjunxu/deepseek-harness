---
schema_version: 1
task_id: dsh-p1-taskboard-start-recheck
state: HANDOFF_READY
active_agent: null
previous_agent: Codex
branch: codely_bridge
tested_code_commit: null
updated_at: "2026-11-30T23:25:22+08:00"
---

# 目录复查与双向接手

最后安装版的三个 native-switch 场景全部通过。Codex→Codely、Codely→Codex 均在原 Run 中止、工具进程范围退出、释放租约及重启 Host 后接手。同一目录内的未提交内容由后一执行器实际读回。打开确认页后目录再次发生变化，Host 拒绝旧确认，没有新增 Run 或模型请求。操作者重新检查并授权后，后继取得第 2 代租约并交付。再次重启后仍待人工验收。[结果与安装包指纹](evidence/local.json)。

同一 macOS 安装包的 executor-default 复测通过。另一客户端将需求从修订 1 改到修订 2 后，旧确认被禁用且当时没有 Run 或模型请求。重新核对需求并授权后，Codex 请求和保存的 TaskSpec 都使用修订 2。另一任务按默认 Codely 执行，两份交付均待验收。[数据](evidence/executor-default.json)。

本地分支 codely_bridge 已提交上一轮实现。本轮验收夹具与记录仍在工作区，个人配置属于用户。Codex 已释放本任务写入权。下一项为 P2-05 同机备份恢复。架构、共享流程和长期知识无需更新。
