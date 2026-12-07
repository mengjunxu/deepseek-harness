---
schema_version: 1
task_id: dsh-tboard-macos-functional-followup
state: DONE
active_agent: null
branch: codely_bridge
updated_at: "2026-12-05T21:14:33+08:00"
---

# Mac 工作台功能复验

本机适用的 44 项工作台 Web 用例均有通过结果。整组运行通过 41 项，4 项 Windows 专用用例跳过。三项旧夹具在修正授权口径后定向重跑通过。恢复测试区分部署默认和经操作者确认的启动，拒绝删去已确认输入中的交付引用。自动领取测试带上原输入确认重放同一命令，并验证缺少确认时拒绝重放。Host、预算和 Client 定向共 50 项通过。

Codely 的两次 Run 在收到人工接受后导出业务备份。独立空库缺少原 SDK Session 和 Codely 日志时，仍按 Run 显示 166 和 328 Token，保留同一次人工接受及交付历史。来源错配和缺少 Codely 检查点的归档被拒绝，接收库保持为空。

从 334 个本地 tarball 离线安装正式构建版。在独立安装中验证任务预算跨重启、SDK 请求按 Run 归属，以及 Codely 用量和人工接受的备份恢复。[复验结果和构建指纹](evidence/macos.json)。

用户授权后置 G2 参考机性能复测。TBOARD-11 的已验收私有归档和记录的 SHA-256 一致，第二台设备恢复及真实远程节点仍待验。先前草稿 PR 的暂缓决定沿用。生产代码、架构和共享 Memory 无需更新。

定向 Oxlint、夹具语法检查、20 项文档快检及差异空白检查通过。测试与验收记录保留在本地工作区。
