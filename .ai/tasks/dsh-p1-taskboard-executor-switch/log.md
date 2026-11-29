# 执行记录

工作区位于 codely_bridge。上一轮交付引用改动仍在工作区，个人配置沿用现状。Codex 为本次唯一写入者。

已接通两个真实 CLI、独立适配器和回环端点。Codely 的首个模型请求可包含本产品的 assistant 消息，隔离检查改用 Codex 首轮独有的材料标记和交付正文。

- PASS `node apps/web/tests/fixtures/taskboard-smoke.mjs --native-switch`。真实 Codex Responses 和 Codely Chat Completions 各收到一次请求。人工退回后，页面禁用跨执行器续接，API 也拒绝指定原会话，Codely 端点收到零次请求。显式授权新 Run 后，模型输入带有退回意见；Codex 独有的材料和原回答未传入。Host 重启后可打开第二份交付的人工验收页。
- PASS `pnpm run release:pack --family dsh --out <out>/dsh --concurrency 4` 打出 323 个当前 DSH 包。配合同一平台的 9 个 vendor 包和 2 个原生包，使用本机 npm 缓存执行 `pnpm run release:verify-packed-install --family dsh --from <dsh> --from <vendor> --from <native> --taskboard native-switch`。独立安装结果与源码构建一致，[结果及固定指纹](evidence/local.json)。
- PASS `node apps/web/tests/fixtures/taskboard-smoke.mjs --native-codely` 和 `node_modules/.bin/vitest run --config vitest.web.config.ts apps/web/tests/taskboard.e2e.ts -t 'dispatches the selected native Codex'`，覆盖相同执行器继续原会话的既有路径。

- PASS `pnpm run lint:contracts-ready`、`pnpm run doc-sync`（42/42）和 `git diff --check`。主计划 P1-07 保持 PARTIAL，工程进度和使用说明已同步。
