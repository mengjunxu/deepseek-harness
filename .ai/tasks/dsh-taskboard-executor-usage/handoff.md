---
schema_version: 1
task_id: dsh-taskboard-executor-usage
state: DONE
active_agent: null
branch: codely_bridge
updated_at: "2026-12-04T23:50:34+08:00"
---

# 外部执行器的 Run 用量

工作台在**原生工具活动**中显示输入、输出和总 Token 数，以及报告来源。Codex 0.153.4 依据当前轮和回放的前一轮累计计数求差。Host 校验执行器、来源和 Run 租约后写入 SQLite。交接及业务备份保留已保存的计数。新建 ACP Session 在提示响应包含可归属计数时记录，续接与缺失证据显示未知。[Codex 协议](https://github.com/openai/codex/blob/rust-v0.153.4/codex-rs/app-server/README.md#turn-events)。

macOS 下使用回环模型验证。Codex 首次执行与续接各显示 10 个输入、1 个输出 Token。一个包含两次模型请求的 Run 显示 20 个输入和 6 个输出。Host 重启及恢复业务备份后仍保留记录。恢复时拒绝来源不匹配的用量，旧备份仍可读取。ACP 协议夹具验证了新建 Session 的正向计数，实机 Codely 运行及续接均未提供可归属数。[本机结果和文件指纹](evidence/macos.json)。

- PASS：`pnpm run build`、184 项定向单测、Codex 实机产品 8 项和构建版 Web 4 项。
- PASS：与 Codely 实机的 Taskboard 回环验收、SDK 原生执行的 keyless Session 回放、改动范围的 lint、Client i18n 和 42 项文档门禁。
- NOT_RUN：跨平台全量测试以及真实模型路由验收。本切片使用 macOS 和回环模型。

改动集中在 Codex 与 ACP 适配器、subagent 结果、Taskboard SDK/Host 历史和界面。已更新 Task、Plan、工程进度和共享 Memory，释放本任务的写入权。架构、正式决策及 WORKFLOW 无需变更。分支仍为 `codely_bridge`，改动保存在本地，未提交或推送。QR-05 保持部分完成，完整政策决定与缺少可归属计数的场景待补。
