---
schema_version: 1
task_id: dsh-p1-reference-preview-cost
state: HANDOFF_READY
active_agent: null
previous_agent: Codex
branch: codely_bridge
tested_code_commit: null
updated_at: "2026-12-01T11:29:17+08:00"
---

# 长会话引用预览的裁剪成本

相同的 1800 条合成消息，带 UTF-8 和 JSON 转义的约 1.02 MB 投影文字，完整引用准备中位数从 1155.730 ms 降到 12.691 ms。24 条对照 0.289 ms 到 0.265 ms。两组的新旧预览、引用提示和遗漏统计一致。[原始基线](evidence/baseline.json)，[最终测量](evidence/final.json)。

包内组合测试 52 项、离线快照 2 项、定向构建与 lint、doc-sync 42 项通过。保留了预算 Agent Note 并同步最终变量通知。该测量覆盖 Session 查询和 Host 引用准备，不含浏览器呈现、模型与网络，G2 参考机性能复测仍待验。

修改在本地工作区，已释放本任务写入权。架构、共享流程与长期知识无需补充。下一步测量历史表层读取生成的追踪数据。
