# 执行记录

2026-11-29T17:59:33+08:00 核对同一任务的运行时、租约代次与命令回放逻辑。最近周额度读数剩余 15%。

PASS 实际 CLI 核对命令和输出，模型端点均在本机。

- `node apps/web/tests/fixtures/taskboard-smoke.mjs --native-codex --native-stop-switch`，['interrupted', 'finished']，代次 [1, 2]，待验收交付 1 份。

- `node apps/web/tests/fixtures/taskboard-smoke.mjs --native-codely --native-stop-switch`，['interrupted', 'finished']，代次 [1, 2]，待验收交付 1 份。

2026-11-29T18:01:45+08:00 周额度剩余 14%。
