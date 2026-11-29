# 执行记录

2026-11-29T17:41:25+08:00 get_usage_limits，10080 分钟窗口，剩余 17%，北京时间 12 月 1 日 17:35 重置。

PASS `node apps/web/tests/fixtures/taskboard-smoke.mjs --native-codex --native-stop-switch`。运行中备份和同一任务的新 Run 均被拒绝；停止后备份成功，原运行时的 launchd 退出证据可核对。后一 Run 在原目录生成唯一交付并保持待验收。

2026-11-29T17:41:57+08:00 get_usage_limits，10080 分钟窗口，剩余 17%，北京时间 12 月 1 日 17:35 重置。

PASS 反向源码验收 `node apps/web/tests/fixtures/taskboard-smoke.mjs --native-codely --native-stop-switch`，原生 Codely 中断，Codex 获得下一代租约。首次安装组合运行在已有的退回切换用例等待超时，尚未执行中止用例。补充超时诊断并与重建分开复验。

2026-11-29T17:54:29+08:00 PASS 独立安装版 release:verify-packed-install --family dsh --taskboard native-switch 离线重跑，退回切换和双向中止切换全部通过。PASS doc-sync（42 项）和 lint:contracts-ready。复查周额度剩余 15%。
