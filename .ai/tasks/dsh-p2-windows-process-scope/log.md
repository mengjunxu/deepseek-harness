# 执行记录

- 2026-12-03 00:56（上海），用 `get_usage_limits` 核实 Codex 10080 分钟窗口剩余 71%，12 月 9 日 14:00（上海）重置。Codex 接手 Windows 专项。已有 Git 改动仅为本地 Codely 设置。
- Windows SDK 在启动前持有命名 Job，Host 保存身份后才启动已加入 Job 的 SDK。重启对账接入原 Session 读路径。开始实际验证前复核 Codex 周额度，剩余 70%。
- 首轮 Windows 实机构建、原生 Job 独占检查、Web 派发和协作停止通过。Job 名称消失可能早于最后一个进程退出，重启对账改为等待独立中继保存零成员凭据。实机重新验证前周额度剩余 66%。
- PASS · Windows 11 x64 原生观察进程实际跨 Host 强制退出，Web 整组 24 项通过，Host、SDK、Win32 和发布约束通过 286 项。构建后最终定向复跑通过 6 项，覆盖崩溃恢复、三个证据负例、停止和权限失败。[命令与证据](evidence/windows-pc.json)。
- `pnpm run doc-sync` 首轮 41 项通过，导出 JSDoc 检查发现三个新函数需显式返回类型。修复后 `pnpm run verify-export-jsdoc`、定向 TypeScript 构建、定向 lint 和 `git diff --check` 通过。周额度复核剩余 62%。macOS 和远程节点按要求暂缓。
