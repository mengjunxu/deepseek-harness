---
schema_version: 1
task_id: dsh-taskboard-run-usage
state: DONE
active_agent: null
branch: codely_bridge
updated_at: "2026-12-04T23:05:56+08:00"
---

# 工作台 SDK 执行用量

在当前或历史执行记录选择 **SDK 请求用量**。控制器通过输入回执和 Session 步骤核对请求归属，分页提供实际模型路线、请求结果、来源和 Token 计数。新记录依赖部署启用 [SDK 请求记账补丁](../../../apps/cli/config/examples/request-accounting.yml)。业务备份恢复后需保留原 Session 文件。

macOS 构建版 Web 复用同一个 Session 执行两次，Host 重启后两次 Run 分别显示 1 和 2 个输入 Token。用量来源未声明时显示未知，计数保留服务商报告口径。跨任务查询被拒绝，Session 文件缺失时显示不可用。[文件指纹与验证结果](evidence/macos.json)。

- PASS：`pnpm run build`、工作台 Client 的 TypeScript 与 bundle 构建、`pnpm run doc-sync` 的 42 项。
- PASS：Taskboard controller 与 Client 50 项定向单测，新增归属查询与弹窗的定向覆盖率均为 100%。
- PASS：`DSH_SNAPSHOT=replay pnpm run test:web:built apps/web/tests/taskboard.e2e.ts` 过滤三项用例，覆盖执行用量、任务预算和 SDK 断连回执。其余 45 项未运行。
- PASS：任务包定向 lint、Client i18n、依赖策略和模块图。
- FAIL：`DSH_OXLINT_THREADS=4 pnpm run lint:contracts-ready` 在 16 个未改动文件中报告 156 项诊断。类型检查与任务包 lint 完成。
- NOT_RUN：全量测试及真实 Provider 验证。本次使用回环模型复现实测归属，无外部模型请求。

(codely_bridge) 分支比本地远端跟踪 ref 多一条 Gemini 入口文档提交。功能改动及先前预算、macOS 恢复记录均保留在本地。已同步 Task、Plan、实施计划和工程进度，释放本 Task 写入权。架构、共享 Memory 和正式决策记录无需更新。整体 QR-05 仍为 PARTIAL，外部执行器记账及完整政策决定另行验收。
