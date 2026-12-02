# 执行记录

2026-12-01T11:16:11+08:00 恢复 P1-13。接手时暂存区和工作树干净。get_usage_limits 的 10080 分钟窗口剩余 83%，北京时间 12 月 7 日 15:29:09 重置。

2026-12-01T11:18:22+08:00 PASS `pnpm run build:official`。PASS 两组 `release:pack` 及 macOS arm64 原生包打包。本地目录为 /tmp/dsh-current-packed.x5hgIpOJ。定向发布验证脚本 lint 通过。get_usage_limits 的 10080 分钟窗口余 83%，北京时间 12 月 7 日 15:29:09 重置。

2026-12-01T11:21:52+08:00 第一次运行各组均输出预期结果，zsh 包装使用保留变量导致包装退出码无效。使用修正后的包装重跑，四条 `npm_config_offline=true pnpm run release:verify-packed-install --family dsh --from <dsh> --from <vendor> --from <native> --taskboard <scenario>` 调用退出码均为 0。场景为 native-switch、executor-default、sdk-session、backup，合计 9 项。[安装结果](evidence/local.json)。

2026-12-01T11:22:49+08:00 PASS 双语记录、`pnpm run test:docs` 20 项及 `git diff --check`。get_usage_limits 的 10080 分钟窗口余 83%，北京时间 12 月 7 日 15:29:09 重置。
