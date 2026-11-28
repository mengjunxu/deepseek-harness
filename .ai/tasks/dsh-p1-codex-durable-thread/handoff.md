---
schema_version: 1
task_id: dsh-p1-codex-durable-thread
state: HANDOFF_READY
active_agent: null
previous_agent: Codex
tested_code_commit: null
updated_at: "2026-11-27T17:57:13+08:00"
branch: codely_bridge
---

# P1-07 正式 Codex 适配器的持久线程回执

单次运行宿主可显式请求留存 Codex 线程。适配器在发布 Run 前核对产品实际创建的线程模式，匹配的轮次成功完成且有答案时才交付原生线程和轮次 ID。未选留存时默认使用临时线程。模型服务失败或取消时均无成功回执。

两个独立的 Codex 0.153.4 app-server 共用隔离的产品目录。首个进程由正式适配器启动，取得回执后退出。第二个进程按线程 ID 恢复，原生历史内有同一已完成轮次和预期答复。测试模型共收到一次请求。[命令与验证结果](log.md)。

下一步在工作台启动流程加入逐 Run 的持久化授权，并将成功回执绑定至 Run、执行器实例、项目和租用工作目录后写入 SQLite。重启后应能查到绑定，旧 Run 和缺少授权的 Run 继续走临时线程路径。后续派发续接前还须验证原生历史与绑定是否一致。当前工作台仅接受新会话。Codely 的未知 ID 对照、跨设备恢复、G2 参考机与草稿 PR 的安排见[主计划](../../../docs/workflows/DSH_IMPLEMENTATION_PLAN.zh.md)。

本步包含共用请求与结果类型、Codex 适配器、类型目录、相关测试和双语文档。验证使用当时的工作树，差异摘要见日志。适配器与工作台授权、续接执行一并提交。既有记忆中的原生历史核对规则仍适用，无需更新共享记忆或工作流。
