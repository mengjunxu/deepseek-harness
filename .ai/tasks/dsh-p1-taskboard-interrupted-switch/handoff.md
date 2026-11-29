---
schema_version: 1
task_id: dsh-p1-taskboard-interrupted-switch
state: HANDOFF_READY
active_agent: null
previous_agent: Codex
branch: codely_bridge
tested_code_commit: null
updated_at: "2026-11-29T17:54:29+08:00"
---

# 原生 Run 中止后的接手

Codex 与 Codely 已双向通过。原 Run 中止前无法导出备份或启动接手 Run。Host 核对原 SDK 运行时的 launchd 进程范围退出后，释放工作目录租约。显式授权的另一执行器在同一目录取得第 2 代租约，产生唯一交付。重启后保留两轮及待验收状态，人工决定数为零。

源码版和独立安装版均使用实际 CLI 和回环模型端点。[两方向结果和文件指纹](evidence/local.json)。当前改动尚未提交，默认执行器偏好在后续任务单独验收。草稿 PR、跨设备和参考机性能验收按原安排暂缓。
