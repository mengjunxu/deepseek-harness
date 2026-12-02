# 执行记录

- 2026-12-01T11:54:33+08:00。get_usage_limits 的 10080 分钟窗口剩余 81%，北京时间 12 月 7 日 15:29:09 重置。

- PASS 正式构建和 DSH、vendor、native 打包，数量分别为 323、9、2。包集指纹见 evidence/artifacts.json。构建产物保存在临时目录。

- PASS 四条 `npm_config_offline=true pnpm run release:verify-packed-install --family dsh --from <dsh> --from <vendor> --from <native> --taskboard <scenario>`，分别为 review、backup、sdk-session、native-switch。四个新建 npm 消费环境均从 334 份本地包解析，退出码 0。8 份输出及夹具指纹见 evidence/local.json。

- PASS `pnpm run test:docs` 20 项及 `git diff --check`。2026-12-01T11:58:12+08:00 get_usage_limits 的 10080 分钟窗口剩余 81%，北京时间 12 月 7 日 15:29:09 重置。
