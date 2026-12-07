---
schema_version: 1
task_id: dsh-tboard-macos-local-acceptance
status: DONE
updated_at: "2026-12-07T11:29:37+08:00"
---

核对当前 Mac 单机工作台的未完成事项，完成本机可运行的功能验收。按实际运行保存证据。参考 Mac 性能继续暂缓，本轮不推送。

[工作台验收矩阵](../dsh-tboard-09/acceptance.md)覆盖 Taskboard PRD 的 AC01–AC20。本轮补验两项缺少独立安装证据的行为。工具轮中同一 Codely 消息的多次写入只计一次，续接另计。若原生进程在回执前退出，无法归属的用量显示未知。

## 剩余范围

- 工作台 G2：NFR02 等待参考 Mac。[发布验收](../dsh-tboard-09/plan.md)。
- 团队交付 G4：人工接受后的业务归档仍待第二台设备恢复，真实远程执行节点另验，草稿 PR 暂缓。[团队验收](../dsh-tboard-11/plan.md)。
- 主产品 V0：还缺正式 SIWC 账号的长回复及完整生命周期、Provider／Executor／Workflow 组合验收和完整显式回退。可选模型审查尚缺线上模型效果验证。Token 与金额上限、官方余额和 credits 保护仍未完成。Web Provider 生产准入另有授权要求。[主实施计划](../../../docs/workflows/DSH_IMPLEMENTATION_PLAN.zh.md#14-p1-当前实现范围)。
