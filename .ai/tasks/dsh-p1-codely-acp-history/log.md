2026-11-29 Codex 核对前序交接与分支，在 `codely_bridge` 分支接手已提交的 Codex 工作台续接实现。工作树原有的 `.codely-cli/settings.json` 修改独立于本任务。

- ACP SDK 1.4.0 按标准会话更新类型解析通知。Codely 的专有 `replace_history` 在解码后的 ACP 流上读取，仅关联当前待确认的恢复请求。
- 实测发现写入进程持有已恢复会话时，同进程再次恢复会得到分叉 ID。改为等待写入进程完全退出，由独立进程复核原 ID、历史及追加的问答，再返回回执。
- PASS `node .ai/tasks/dsh-p1-codely-acp-history/evidence/probe.mjs`。需要已构建的工作区依赖、可用的 Node 与 PATH 中的 Codely。使用临时 HOME、临时工作目录、回环模型及合成凭据。两轮仅两次模型请求，第二次请求中按顺序找到原用户消息、原答复及本轮输入。未知会话、错误摘要、不同目录及已经过期的回执均未增加请求。摘要结果见 [local.json](evidence/local.json)。
- PASS `node_modules/.bin/vitest run packages/subagent/subagent-acp/tests/codely-history.spec.ts packages/subagent/subagent/tests/service.spec.ts packages/subagent/subagent-acp/tests/subagent-acp.spec.ts`，3 个文件、132 项；包含重复或错配通知及核验中途取消时两个进程的退出。
- PASS `pnpm run test:snapshot -t taskboard-native-executor`，1 项既有 SDK 快照。PASS `pnpm run typecheck` 与 `pnpm run lint:contracts-ready`。已刷新配置与 Cordis 类型目录。
- PASS `pnpm run test:docs`，20/20。PASS `pnpm run doc-sync`，42/42。PASS `git diff --check`。更新主实施计划、工程进度与长期记忆，释放本任务写入权。
