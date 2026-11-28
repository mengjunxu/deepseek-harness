2026-11-28 Codex 接手。已核对前序任务释放写入权、当前分支及工作树。

- 正式 Codex 0.153.4 两轮测试使用回环 Responses 端点。测试直接检查第二次请求包含首轮用户输入、助手答复及本次新输入。使用其他工作目录、未知线程、伪造轮次和已被更新的旧回执时，端点请求数保持不变。
- 从真实工作台启动保留会话、重启、恢复备份、退回交付，再在启动窗口重新确认 Codex、留存和继续原会话。第二份交付进入人工验收，生成同一线程不同轮次的回执。SDK 的两轮会话已写入快照。
- 在负例中发现，仅凭 SDK 备份中曾经出现过的事件可接纳已经前进的 SDK 历史。已对留存 Run 增加最近 SDK 位置核对；用分别匹配的 SDK 历史区分 SDK 和原生历史不符的场景。

- PASS `node_modules/.bin/vitest run packages/subagent/subagent-codex/tests/{subagent-codex,real-product}.spec.ts packages/subagent/subagent/tests/service.spec.ts packages/api/taskboard-controller/tests/taskboard.host.spec.ts`，150 项。含原生读取后、恢复响应返回前位置前进、历史项为空或工作目录改变的协议对照。
- PASS `node_modules/.bin/vitest run --config vitest.web.config.ts apps/web/tests/taskboard.e2e.ts -t 'dispatches the selected native Codex'`，1 项（35 项未选择）。浏览器重新授权、第二轮返回人工验收、备份回执链校验、缺失原生文件、工作台回执落后于原生历史均有断言。两个失败 Run 均无新交付及模型调用。
- PASS `pnpm run test:snapshot -t taskboard-native-executor`，1 项（209 项未选择）。回放验证两轮 SDK 日志重启。PASS `pnpm run typecheck`、`pnpm run build:lib:client`、`pnpm run build:web`、`pnpm run lint:contracts-ready`。
- 初轮文档检查发现新测试中两个 ID 的类型需显式区分，配置目录需要刷新。已修正测试声明，并执行 `pnpm run gen-cordis-catalog` 与 `pnpm run gen-config-catalog`。
- PASS 修正后的 `pnpm run doc-sync`，42/42。PASS `git diff --check`。本机 Codex 续接验收完成，释放写入权。
