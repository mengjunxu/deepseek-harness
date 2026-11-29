---
schema_version: 1
task_id: dsh-p1-taskboard-checkpoint-source
state: HANDOFF_READY
active_agent: null
previous_agent: Codex
branch: codely_bridge
tested_code_commit: null
updated_at: "2026-11-29T18:27:14+08:00"
---

# 核对前序目录及执行器

最近一次执行的目录及授权保留在原 Run 中。启动对话框和历史输入视图按前序 Run ID 读取这两项。老记录缺少授权时省略执行器。已在 Chromium 中验证双向启动、重启后的已保存输入和旧备份导入。
