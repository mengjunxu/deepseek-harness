---
schema_version: 1
task_id: dsh-taskboard-budget-display
state: DONE
active_agent: null
branch: codely_bridge
updated_at: "2026-12-04T10:04:07+08:00"
---

# 启动前查看任务预算

启动确认页显示任务可用的修复次数；选择 SDK 时还显示该任务在所选路线下的请求额度。两项均列出上限、已用和剩余次数。未配置与无法读取分别提示。动态配置超出静态预览支持范围时，窗口提示无法读取。

macOS 构建版 Web 在本地模型上耗尽一次请求后，重启 Host 并为同一任务新建 Session，窗口仍显示剩余零次，再次执行被拒绝。另一任务仍有独立额度。[测试结果与文件指纹](evidence/macos.json)。

构建、类型检查、定向单元及浏览器测试、文档门禁和构建后 lint 通过。全仓重复检查仍报告两处已有重复，涉及 sdk-tools.ts、confirmation.ts 和 request-records.ts，三份文件与 HEAD 一致。改动保存在本地，写入权已释放。架构、共享记忆及工作流无需更新。
