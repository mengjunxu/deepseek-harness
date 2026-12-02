# 执行记录

- 2026-12-02 23:26（上海），从 `get_usage_limits` 的 Codex 10080 分钟窗口读得剩余 87%，于 12 月 9 日 14:00（上海）重置。Codex 接手 Windows 验收。
- 2026-12-02 23:34（上海），锁定依赖安装及 Windows 构建通过。Host 和 Session 相关测试使用 Windows CI 的 90 秒外层限时复跑通过，共 158 项。Git 交付验证保留单条命令执行时限。独立 Web Host 恢复 Mac 团队测试备份通过。[接收证据](../dsh-tboard-11/evidence/windows-team-receiver.json)。Codex 10080 分钟窗口剩余 86%。
- PASS `pnpm install --frozen-lockfile`、`pnpm run build`。
- PASS `pnpm exec vitest run packages/api/taskboard-controller/tests/taskboard.host.spec.ts packages/session-query/session-query/tests/session-query.spec.ts packages/session-query/session-query/tests/tracing.spec.ts packages/context/session-reference/tests/session-reference.spec.ts --testTimeout 90000`，158 项。
- PASS `pnpm exec vitest run --config vitest.web.config.ts apps/web/tests/taskboard.e2e.ts`，17 项通过，25 项按平台跳过。
- PASS `node .ai/tasks/dsh-tboard-04/evidence/stop.mjs --controlled-tool`、无参数停止探针、`--force-deadline` 探针和 `node .ai/tasks/dsh-tboard-04/evidence/permission.mjs`。
- PASS `node apps/web/tests/fixtures/taskboard-smoke.mjs --team-import .ai/tasks/dsh-tboard-11/evidence/portable-team-backup.json`。
- FAIL Windows `node node_modules/vitest/vitest.mjs run --config vitest.snapshot.config.ts snapshots/sdk/sdk.snapshot.ts -t 'taskboard-project-memory|taskboard-dispatch|taskboard-milestone'`。正确转义回放 JSONL 的目录后，这三项通过 Session 内容比对，工具清单仍因 Windows 使用 `pwsh` 与已保存的 `bash` 不同而失败。
- 2026-12-03 00:26（上海），实施 P2-03、P2-04 回执核对、P2-06、P2-07 后，Windows 构建、160 项 Host 与 Session 测试、42 项 `pnpm run doc-sync` 检查均通过。独立 WSL 环境通过 4 项 SDK 回放的完整比对。Windows 的工具清单与 macOS/Linux 的黄金文件不同。
- 2026-12-03 00:30（上海），串行 Web 回归 19 项通过，交付队列有一次 SDK 权限握手未完成。同一构建单独复跑交付用例通过。
- 2026-12-03 00:34（上海），`node node_modules/vitest/vitest.mjs run --config vitest.web.config.ts apps/web/tests/taskboard.e2e.ts --reporter=verbose` 完整复跑通过，20 项通过，23 项按平台跳过。[最终构建与验证](evidence/final.json)。
