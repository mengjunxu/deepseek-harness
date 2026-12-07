# 执行计划

- [x] 核对产品需求、实施计划、任务证据和 Git 状态。
- [x] 首次 Web 整组发现备份负向夹具依赖归档顺序。按 Delivery ID 分别验证两种证据缺失，修正后整组通过。
- [x] 重新构建和打包，从独立离线安装验证用量、备份、原生 Codely、双向接手和人工审查。
- [x] 运行 SIWC 定向用例和受控浏览器路由用例，整理剩余的账号、设备及产品功能。
- [x] 保存执行结果与指纹。[macOS 验收证据](evidence/macos.json)。

## 已执行验证

- `pnpm run test:web:built apps/web/tests/taskboard.e2e.ts` 修正后 44 通过，4 跳过。
- `pnpm run build:official`、`pnpm run release:pack --family dsh`、`pnpm run release:pack --family vendor`、原生包 `build:ts` 和 macOS arm64 的 `pnpm pack` 通过。
- `npm_config_offline=true pnpm run release:verify-packed-install --family dsh --from <dsh> --from <vendor> --from <native> --taskboard <scenario>` 的 `usage`、`backup`、`native-codely`、`native-switch`、`review` 五组通过。
- `pnpm exec vitest run packages/experimental/chatgpt-plan/tests` 22 通过。`DSH_SNAPSHOT=replay pnpm run test:web:built apps/web/tests/entry-intent-routing.e2e.ts` 3 通过。
- `pnpm run test:docs` 20 通过。两份修改文件的 `node --check`、定向 Oxlint 与 `git diff --check` 通过。
