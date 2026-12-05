---
schema_version: 1
task_id: dsh-taskboard-codely-usage-probe
state: DONE
active_agent: null
branch: codely_bridge
updated_at: "2026-12-05T00:14:19+08:00"
---

# Codely 回环模型用量转发验收

本机 Codely 1.0.0-nightly.53 使用 OpenAI Chat Completions 流式接口。两次独立新建 ACP 会话都发送 `stream_options.include_usage: true`，回环模型都在最终用量帧返回输入 137、输出 29、总计 166。原始 `session/prompt` 响应均只有 `stopReason: end_turn`，观察期间无 `usage_update`，工作台记录没有 `nativeUsage`，浏览器显示 `Unknown`。[观测值与文件指纹](evidence/macos.json)。

`node apps/web/tests/fixtures/taskboard-smoke.mjs --codely-reported-usage` 连跑两次，结果一致。原有 `--native-codely` 实机回归通过。ACP 测试夹具在响应显式提供用量时，适配器可读取正确计数。此结论适用于所测版本、请求接口和标准流式用量帧。

改动涉及 Web 验收夹具、Task、Plan、工程进度与共享 Memory。产品实现、架构、正式决策和 WORKFLOW 无需更新。工作区保留既有改动，未提交或推送。已释放本任务写入权。
