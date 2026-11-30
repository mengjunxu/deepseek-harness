---
schema_version: 1
task_id: dsh-p2-native-handoff-restore
state: HANDOFF_READY
active_agent: null
previous_agent: Codex
branch: codely_bridge
tested_code_commit: null
updated_at: "2026-11-30T23:31:05+08:00"
---

# 换执行器后的同机备份恢复

P2-05 单机验收通过。独立安装的 macOS 工作台在三个场景中拒绝了前序 Session 错配的备份，空白 SQLite 保留原 Run 和后继 Run 的授权、前序引用及交付。两个中止接手方向恢复后仍待人工验收。退回后从 Codex 切换到 Codely 的测试任务恢复后，经浏览器接受第二份交付，重启后仍完成。业务备份将两个 Session 文件标记为缺失，恢复时的模型请求增量为零。[安装验收数据](evidence/installed.json)和[验证命令](log.md)。

本轮修改工作台浏览器与安装验收夹具、双语主计划和工程进度。工作区保留本轮修改与用户个人配置，Git 暂存区为空。Codex 已释放写入权。架构、共享流程和长期知识无需更新。

下次优先核对 P1-06 的 Chat 与 Task 输入组装及 Session / Run 已保存数据，按现有所有者确定可验收步骤。草稿 PR、跨设备恢复及 8 核 16GB 参考机 G2 继续待验。
