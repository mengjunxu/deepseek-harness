---
schema_version: 1
task_id: dsh-p1-taskboard-shared-openai-credential
state: HANDOFF_READY
active_agent: null
previous_agent: Codex
tested_code_commit: null
updated_at: "2026-11-29T11:56:40+08:00"
branch: codely_bridge
---

# 工作台跨任务复用部署凭据

同一个已认证的 Chromium 页面创建并启动两个独立任务，SDK 通过已配置的 OpenAI 路线执行。两个 Run 使用同一份部署密钥，Session ID 不同，各自的模型请求只含本任务的输入。该密钥未出现在任务规格、模型请求正文或业务备份中。源码构建与独立安装的 macOS 产品均已验证，模型端点为回环夹具。补丁变更拒绝和原生 Codely 续接及文件权限回归也已通过。[结果与固定指纹](evidence/local.json)和[命令](log.md)。

本步改动集中在 Web 浏览器夹具、部署回归、双语部署说明和主实施计划。现有部署配置已满足跨任务复用，无需修改凭据存储、启动授权、共享流程或架构。设备、草稿 PR 沿用既有安排。本步与 Codely 适配器、工作台续接及各自的交接记录一并提交。
