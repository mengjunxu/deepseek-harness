# 执行记录

- 2026-12-01T12:10:27+08:00。get_usage_limits 的 10080 分钟窗口剩余 80%，北京时间 12 月 7 日 15:29:09 重置。

- 基线通过已构建包测得，两组各 11 个暖样本。[完整基线](evidence/baseline.json)。

- 从已打包的同一基线产物重跑。原比较只归零时间，窗口结果仍含不同随机消息 ID。归一化合成时间与消息 UUID 后，两组的四类查询输出摘要全部匹配。
- 6000 条合成日志，7 条事件窗口 13.394 → 0.054 ms、列表 14.955 → 0.648 ms、文本筛选 16.419 → 1.910 ms、位置追踪 14.825 → 0.640 ms。各 11 个暖样本。
- PASS 查询与引用 222 项，工具查询与交付 273 项，离线快照 3 项，文档快速检查 20 项。定向构建和 lint 通过。正式构建与浏览器调用方复核仍在运行。

- PASS `pnpm run build:official`。PASS `pnpm run test:web:built apps/web/tests/present.e2e.ts apps/web/tests/tool-details.e2e.ts` 4 项。完整 Host/Client 构建的查询指纹已保存。
