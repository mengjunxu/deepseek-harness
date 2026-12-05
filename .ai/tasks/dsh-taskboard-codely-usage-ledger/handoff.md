---
schema_version: 1
task_id: dsh-taskboard-codely-usage-ledger
state: DONE
active_agent: null
branch: codely_bridge
updated_at: "2026-12-05T01:26:51+08:00"
---

# Codely 会话日志用量

Run 授权保存在此设备上的 Codely 对话时，ACP 适配器在写入进程退出后重新核对工作目录、会话和有序历史。核对通过后读取本地 v1 日志，匹配输入与回复的 ID 和正文，并通过本轮工具调用 ID 核对工具轮次。计数采用各消息 ID 的末次写入，保存模型给出的输入、输出和总数。受支持的日志缺失、范围不连续或计数无法归属时，用量保持未知。新建 ACP 会话的显式用量仍可作为独立来源。

Host 在 Run 的有效租约下将计数与 Codely 检查点一同写入现有 SQLite 记录。当前 Run、以往执行及备份保留来源与计数。历史 Run 的计数在新 Run 执行后保持原值。产品代码位于 ACP 适配器、子代理投影类型、工作台控制器及工作台 UI。用户文档位于对应包的 README。

## 验收

- PASS `node apps/web/tests/fixtures/taskboard-smoke.mjs --codely-local-usage`。首次 137/29/166，重启后续接 281/47/328。重启后首次用量仍在 SQLite。
- PASS `node apps/web/tests/fixtures/taskboard-smoke.mjs --codely-local-usage-multi`。首轮两次模型请求及一次工具调用，序号 4 与 7 重写同一 ID，去重后 418/76/494。续接同一原生会话另存 397/53/450。
- PASS `node apps/web/tests/fixtures/taskboard-smoke.mjs --codely-local-usage-crash`。回环返回 137/29/166 后，夹具在提示回执前以 SIGKILL 终止自己的 Codely 子进程。Run 失败、没有检查点和用量，浏览器显示 Unknown。
- PASS `node apps/web/tests/fixtures/taskboard-smoke.mjs --codely-reported-usage`。ACP 回执缺少计数，工作台仍从日志保存 137/29/166，浏览器显示来源。
- PASS ACP 的三组定向用例 122 项，适配器、历史核对及日志读取的定向覆盖率均为 100%。工作台 Host 用例 46 项通过。
- PASS `pnpm run build`、`pnpm run doc-sync`（42 项）、定向 Oxlint、夹具语法检查及 `git diff --check`。

[脱敏回环证据与受测源文件指纹](evidence/macos.json)。

本机验收使用 Codely 1.0.0-nightly.53 与回环模型。此实现面向新完成的留存 Run。共享 Memory 与工程进度已更新，架构、正式决策及共享工作流沿用现有规则。改动保留在 codely_bridge 的本地工作区，未提交或推送。已释放 Task 写入权。

## Codely 独立分支复验

`codex/codely-usage` 从远端 `codely_bridge` 的基线提取 Codely 日志用量功能和依赖的 Run 存储代码。macOS 使用 Node 26 和 Codely 1.0.0-nightly.53 复验通过。Web Host 重启后分别保存 166 和 328 Token；含工具调用的首轮去重后保存 494 Token，续接保存 450 Token；强制退出的 Run 显示未知。构建、167 项定向测试、42 项文档门禁、定向 lint、Client i18n 和依赖检查均通过。
