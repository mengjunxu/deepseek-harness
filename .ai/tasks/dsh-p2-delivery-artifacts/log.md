# 执行记录

- 2026-12-02 23:38（上海），在 Windows 验收检查点之后读取 `get_usage_limits`。Codex 10080 分钟窗口剩余 85%，12 月 9 日 14:00（上海）重置。
- 2026-12-02 23:50（上海），`pnpm run build` 和 `node apps/web/tests/fixtures/taskboard-smoke.mjs --delivery` 通过。浏览器选入引用后，模型收到的 JSON 与预览一致，恢复后可再次读取。范围、版本、路径与确认摘要的负例均被拒绝。正文归一化修复了描述首尾空白导致的预览和持久化差异。`pnpm run verify-persistence-changes` 确认 65 个 Session 持久化根未变。
- 2026-12-02 23:54（上海），工作台 Host 43 项、Windows Web 18 项及 `pnpm run test:docs` 的 20 项通过。新增 SDK 快照在 Windows 内容比对后进入平台工具清单比对，因 `pwsh` 与黄金文件中的 `bash` 不同而失败。
- 2026-12-03 00:20（上海），独立 WSL Linux checkout 使用 Node 22.19.0、已发布的 Linux 系统插件 0.1.2 和当前快照夹具。SDK 的交付引用、派发、里程碑和项目记忆共 4 个快照通过内容与工具清单比对。
