---
schema_version: 1
task_id: dsh-tboard-macos-local-acceptance
state: DONE
active_agent: null
branch: codely_bridge
updated_at: "2026-12-07T15:40:43+08:00"
---

# Mac 单机工作台验收

备份负向夹具按人工接受和退回对应的 Delivery ID 选择样本。删去后继 Run 引用的检查记录与删去最终交付的检查记录各验证对应错误。修正后，工作台 Web 整组 44 项通过，4 项 Windows 专用用例跳过。

正式构建包含 323 份 DSH 包、9 份 vendor 包和 2 份本机原生包。五组独立离线安装验收通过，共 13 项场景，覆盖用量、备份、原生 Codely 续接和文件审批、Codex 与 Codely 双向接手、人工审查和修复。用量入口新增工具轮与异常退出两项场景。Codely 第一 Run 两次模型请求与一次工具调用，重复消息去重后为 494 Token。续接的第二 Run 独立计 450 Token。回执前强制终止时，Run 失败，用量显示未知。

SIWC 定向 22 项与受控浏览器路由 3 项通过。受控路由覆盖限流、额度不足和断流后的手动改选。线上账号和模型未参与本轮验收。[结果与指纹](evidence/macos.json)。

G2 的 NFR02 继续等待参考 Mac。第二台设备恢复人工验收后的业务归档、远程执行节点及主产品尚缺的功能见[任务范围](task.md#剩余范围)。本轮修改仅涉及工作台验收夹具、安装验证脚本和任务记录。架构、共享开发流程、Memory 与正式决策无需更新。

本轮验收改动存入 `codely_bridge` 的独立本地提交，未推送。单写权已释放。
