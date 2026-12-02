---
schema_version: 1
task_id: dsh-p2-run-context
state: HANDOFF_READY
active_agent: null
previous_agent: Codex
branch: codely_bridge
tested_code_commit: null
updated_at: "2026-12-02T17:17:04+08:00"
---

# SDK Run 上下文预览

工作台在启动 SDK Run 前显示新增输入、模型路由预算和前序检查点。Host 按序列化 UTF-8 字节计算预算，事务复核实际输入和确认摘要。超限时操作者可缩短任务或调整材料。已保存的输入和 TaskSpec 显示受理时的字节数、上限和检查点。续接仍从 SDK 读取原 Session 历史。

正式构建、控制器 43 项、构建后工作台 7 项、SDK 回放 3 项和文档门禁 42 项通过。模型请求使用本机环回端点。专项核对预算边界、确认后材料替换被拒、首次派发、原 Session 续接和记录随备份恢复。另一个专项核对 OpenAI gpt-5.4-mini 的配置及跨任务凭据复用。[本机验收和产物指纹](evidence/local.json)。

本轮改动位于工作台控制器、客户端、测试及其文档和生成目录。分支领先远端四次提交，改动仍在本地工作区，继承修改已保留。无需更新共享流程、架构决策或长期知识，已释放写入权。P2-02 的下一步是复用 Chat 的历史保留逻辑，让操作者为新 Session 选入预算内的历史片段。
