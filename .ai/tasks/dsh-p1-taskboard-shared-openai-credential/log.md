2026-11-29 已核对主计划、已完成的 Codely 交接及本地未提交代码。采用测试部署提供一次临时凭据。

源码构建下浏览器用例已通过。一次 Host 配置供原失败重试和两个独立任务使用，共 4 次回环请求；已核对两个独立 SDK Session、任务上下文、TaskSpec 和备份。

- PASS `pnpm run build:official`。从当前工作树打出 323 个 DSH 包、9 个 vendor 包及 2 个 macOS 原生包，安装时通过本地 npm 缓存解析依赖。
- PASS `pnpm run release:verify-packed-install --family dsh --from <dsh> --from <vendor> --from <native> --taskboard openai`。独立安装的 CLI 为 0.1.7-rc.2。已有失败重试用例产生 2 次请求，另有同页创建的两个任务各 1 次，共 4 次，端点逐次核对 Authorization、模型与路径。密钥由夹具随机生成，任务无须提供密钥。
- PASS 相同安装输入的 `--taskboard native-codely`。原生会话续接通过，人工退回后第二份交付待验收。单独的文件权限对照中，允许写入产生 1 个变更文件，拒绝写入产生 0 个。
- PASS `node_modules/.bin/vitest run --config vitest.web.config.ts apps/web/tests/taskboard.e2e.ts -t 'reuses the configured OpenAI credential'` 及 `-t 'rejects a changed SDK patch'`，各 1 项。PASS 三个变更的测试文件的 oxlint、`pnpm run doc-sync`（42/42）及 `git diff --check`。
