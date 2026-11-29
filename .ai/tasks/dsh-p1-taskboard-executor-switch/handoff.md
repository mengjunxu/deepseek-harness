---
schema_version: 1
task_id: dsh-p1-taskboard-executor-switch
state: HANDOFF_READY
active_agent: null
previous_agent: Codex
branch: codely_bridge
tested_code_commit: null
updated_at: "2026-11-29T17:19:23+08:00"
---

# 同一任务从 Codex 切换到 Codely

工作台对退回的 Codex 交付保留人工决定。选择 Codely 并明确授权后，新 Run 使用独立的 SDK 和原生会话，收到退回意见，并保存前序 Run 的交付 ID、版本及快照指纹。直接请求 Codely 续接 Codex 历史会在派发前被拒绝。重启后，两份交付和一次退回仍在 SQLite 中，第二份交付可在浏览器接受或退回。

macOS Chromium 已覆盖源码构建和独立安装版。两个实际 CLI 分别使用本机 Responses 和 Chat Completions 端点。[固定指纹与结果](evidence/local.json)及[验证命令](log.md)。

本次新增双执行器浏览器验收和安装包验证入口，更新了主计划、工程进度和使用说明。改动位于 codely_bridge 工作树，尚未提交或推送。上一任务的前序交付引用和用户个人配置是接手前已有的改动。共享流程、架构和长期知识索引无需更新。

P1-07 保持 PARTIAL。下一项可在本机验收执行中止后的切换，核对原 Run 停止、租约释放和新执行器接手。草稿 PR、跨设备恢复和参考机 G2 仍按原安排待验。
