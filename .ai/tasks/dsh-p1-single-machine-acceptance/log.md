# 执行记录

- 2026-12-01T16:26:36+08:00。get_usage_limits 的 10080 分钟窗口剩余 77%，北京时间 12 月 7 日 15:29:09 重置。

- PASS `pnpm run release:pack --family dsh --out <dir> --concurrency 4`，323 份当前 tarball。此前 9 份 vendor 和 2 份 native 的清单指纹匹配。
- PASS 四条离线 `release:verify-packed-install`，分别为 review、backup、native-switch、sdk-session，合计 9 项。PASS `node apps/web/tests/fixtures/taskboard-smoke.mjs --native-codely`，包含原生会话位置比对和篡改拒绝。实网 OpenAI 编码沿用 TBOARD-09 的已核实证据，本轮模型端点为环回测试服务。

- PASS `pnpm run test:web:built apps/web/tests/taskboard.e2e.ts`，40 项，315.06 秒。PASS `pnpm run test:docs` 20 项、双语配对及 `git diff --check`。状态、范围和后续项目已记入主计划。

- 2026-12-01T16:32:38+08:00。get_usage_limits 的 10080 分钟窗口剩余 76%，北京时间 12 月 7 日 15:29:09 重置。
