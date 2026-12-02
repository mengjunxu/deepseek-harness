# 执行记录

- 2026-12-01。前序表层读取测试完成，工作区修改完整保留。Git 分支 codely_bridge 领先远端四次提交。正式七天窗口最近读数剩余 82%。

- 2026-12-01。旧构建缺少 Session ID，浏览器断言按预期失败。改动后 PASS `pnpm run build:official`、`pnpm exec tsc -b packages/client/ui-taskboard/tsconfig.json`、`pnpm run verify-client-ui-i18n` 和脚本 `scripts/run-oxlint.ts` 的三文件定向检查。
- PASS `pnpm run test:web:built apps/web/tests/taskboard.e2e.ts -t 'runs an SDK task, handles native requests|restores a checked backup|explicit repair Run|bidirectional|takes over|Codely.*same'`，3 项。当前 Run 的 Session、回执和事件与 Host RPC 一致。恢复旧 Run 后，从历史入口仍可比对 Session、回执以及缺少原文件的提示。
- PASS `pnpm run test:snapshot snapshots/sdk/sdk.snapshot.ts -t 'taskboard-dispatch|taskboard-milestone|taskboard-native-executor'`，3 项。PASS `pnpm run test:docs`，20 项。
- PASS `node apps/web/tests/fixtures/taskboard-smoke.mjs --native-switch`，退回、切换与重启后人工接受。PASS 同一脚本分别指定 `--native-codex --native-stop-switch` 和 `--native-codely --native-stop-switch`，双向代次 [1, 2]，一次新交付。首次单独使用 `--native-stop-switch` 未启用执行器，启动按钮按设计禁用；补齐选项后通过。

- 2026-12-01T11:41:32+08:00。get_usage_limits 的 10080 分钟窗口剩余 81%，北京时间 12 月 7 日 15:29:10 重置。
