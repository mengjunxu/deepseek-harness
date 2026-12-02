# 执行记录

- 2026-12-01T11:41:32+08:00。get_usage_limits 的 10080 分钟窗口剩余 81%，北京时间 12 月 7 日 15:29:10 重置。Codex 取得写入权。

- 基线使用 Node 26.5.0 和现有构建，三组各 11 个样本。短样本将历史读取位置限定在最后一条。完整数据和查询产物指纹见 evidence/baseline.json。

- PASS `pnpm exec vitest run packages/session-query/session-query/tests packages/session-query/session-query-sqlite/tests packages/context/session-reference/tests`，222 项。最新读取拒绝无效的后续事件，保存位置读取仍返回有效前缀。
- PASS `pnpm run test:web:built apps/web/tests/reference-composer.e2e.ts`，6 项。PASS `pnpm run test:snapshot snapshots/session/headless.snapshot.ts -t session-reference-spill`，2 项。
- PASS 包 TypeScript 构建、Host 定向 bundle、查询文件和回归测试的定向 lint、`pnpm run test:docs` 20 项及 `git diff --check`。三组时延及构建指纹见 evidence/final.json。

- 2026-12-01T11:45:39+08:00。get_usage_limits 的 10080 分钟窗口剩余 81%，北京时间 12 月 7 日 15:29:09 重置。
