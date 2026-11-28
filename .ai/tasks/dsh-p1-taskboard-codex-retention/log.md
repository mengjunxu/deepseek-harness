2026-11-28 Codex 接手。工作树含前序适配器改动及独立的 Codely 设置修改。

- Web 启动窗口默认使用临时线程，选中 Codex 后才可单独授权留存。SDK 接收宿主为本次 Run 设置的留存标记，完成后连同工具计数报告原生线程与轮次。
- Host 在同一 SQLite 事务内核对当前租约、Run 授权和回执重放。线程和轮次保存在原 Run 下，共用其项目、工作目录、执行器名称、配置引用和 SDK 补丁摘要。备份恢复重新计算含留存选择的授权指纹。
- PASS `pnpm run build:lib:client`、`pnpm run build:web`。PASS `pnpm run doc-sync`，42 项。
- 首次运行浏览器用例时，与文档检查并行的宿主重建短暂移除了 CLI 入口，导致归档恢复前启动失败。改为在宿主构建完成后执行。
- PASS `pnpm run typecheck`、`pnpm run lint:contracts-ready`、`git diff --check`。
- PASS `node_modules/.bin/vitest run packages/api/taskboard-controller/tests/taskboard.host.spec.ts`，37 项。验证缺少授权、租约失效、同一回执重试和替换已有轮次。
- PASS `node_modules/.bin/vitest run --config vitest.web.config.ts apps/web/tests/taskboard.e2e.ts -t 'dispatches the selected native Codex'`。浏览器选择 Codex 并勾选留存，正式 SDK 执行后从产品本地历史查到相同线程及完成轮次。原 SQLite 重启、备份恢复、拒绝未经授权的续接、保持待人工验收均通过。模型端点使用本地测试服务。
