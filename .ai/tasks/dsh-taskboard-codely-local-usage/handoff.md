---
schema_version: 1
task_id: dsh-taskboard-codely-local-usage
state: DONE
active_agent: null
branch: codely_bridge
updated_at: "2026-12-05T00:32:46+08:00"
---

# Codely 会话日志的用量归属

Mac 上的 Codely 1.0.0-nightly.53 将用量写入 `~/.codely-cli/tmp/<project-hash>/chats/<session-id>.jsonl`。日志头的 `durableSessionId` 与 Taskboard 保留的 Codely 会话 ID 一致。助理消息的 `msg.tokens` 保留输入、输出和总量。两次 Run 共用会话，中间重启 Web Host。第一轮序号 3–4 读取 137/29/166，第二轮序号 13–14 读取 281/47/328。[结构化证据](evidence/macos.json)。

归属验证依次使用 Run 的 SDK 输入回执、ACP 提示的内容哈希、与工作台相同的历史摘要、历史消息 ID 以及持久化日志序号。两次普通 Run 的消息内容和计数均吻合。ACP 的 `replace_history` 在实测中带有消息 ID，但省略计数。工作台现有写入流程没有实现此日志读取。

工具调用对照中，模型两次返回用量，日志保留两组计数。其中一个消息 ID 产生两条带同一组计数的 `put` 记录。ACP 返回成功，但历史回放的助理文本与实时输出不一致，工作台 Run 失败且未保存 Codely 检查点。通用归属需要按消息 ID 折叠日志更新，并在 Run 完成时保存通过验证的日志范围。日志缺失或没有可核对边界时，用量保持未知。当前已验证普通已完成 Run，带工具及异常退出需独立验收。

启用 OpenAI 调试日志后产生两个文件，流式样本的响应字段均为空。非 ACP 的 `--output-format json` 在隔离环境要求 Codely OAuth 后退出，未执行模型请求。该验证仅在隔离目录内读取本次探针生成的会话和调试文件。

- PASS：`node apps/web/tests/fixtures/taskboard-smoke.mjs --codely-local-usage` 与 `--codely-local-usage-logging`。
- PASS：`--codely-local-usage-multi` 验证工具调用反例与重复日志项，`--codely-reported-usage` 保持原 ACP 基线。
- PASS：修改的验收夹具语法检查与 `git diff --check`。

已更新验收夹具、Task、Plan、工程进度和共享 Memory。待开发的日志归属能力仍使用当前工作台存储职责，架构、决策和共享工作流无需变更。本次为验证，改动保存在本地，未提交或推送。已释放 Task 写入权。
