2026-11-29 Codex 接手，已核对 Git 工作树、原生 ACP 回执与工作台 Codex 实现。

- 工作台新增单次 Codely 留存授权，入队指纹包含本次选择。Host 在原租约下持久化位置，验收前须有回执。项目、目录、分支、适配器补丁、SDK 历史与前序原生位置沿用同一 Run 的记录。
- 真实 Chromium 已在隔离的 Web/SQLite 中退回首份交付，重新授权后续接并生成第二份交付；重启后相同的两次授权、回执和一次人工退回均可读出。测试修正了重启后重复等待已确认欢迎提示的问题。备份副本上的过期回执或错误摘要均未产生额外交付。

- PASS `node apps/web/tests/fixtures/taskboard-smoke.mjs --native-codely`。通过正式 Web 与 SDK 启动真实 Codely；模型使用回环端点和合成输入。首次进程退出、Host 重启及导出恢复均读回同一份回执。第二次启动的保存项默认未勾选；选择继续并入队后，模型收到有序首轮问答和新反馈，原会话 ID 相同且摘要更新。重新打开浏览器确认再次交付的接受与退回按钮仍可用。两轮均保留人工决定。[本机结果](evidence/local.json)。
- PASS `node_modules/.bin/vitest run packages/api/taskboard-controller/tests/taskboard.host.spec.ts`（38 项）。PASS `node_modules/.bin/vitest run --config vitest.web.config.ts apps/web/tests/taskboard.e2e.ts -t 'dispatches the selected native Codex'`（1 项）。PASS `pnpm run test:snapshot -t taskboard-native-executor`（1 项），SDK 恢复的两轮均完成。
- PASS `pnpm run typecheck`、`pnpm run build:lib:client`、`pnpm run build:web`、`pnpm run lint:contracts-ready`。已刷新 Cordis 类型目录和双语记录。已将前序交接中的提交短号换为仓库内引用；修正后 `pnpm run test:docs` 通过 20/20。
- PASS `pnpm run doc-sync`，42/42。PASS `git diff --check`。已更新主计划与工程进度，验证工作树的源文件摘要见验收结果。本任务释放写入权。
