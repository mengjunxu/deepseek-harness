# DSH ChatGPT 集成工程进度总结（截至 2026-12-05）

本文件是[主实施计划](../docs/workflows/DSH_IMPLEMENTATION_PLAN.zh.md)第 12 节 Checklist 与各任务记录的人工可读叙事投影，回答"完成了什么、已经可以使用什么"。状态权威始终以主计划第 12 节与对应任务记录为准，本文件不另建状态体系；每次重要里程碑后更新本文件。

## 2026-12-05 工作台读取 Codely Run 用量

授权保存在设备上的 Codely 对话后，工作台可显示从核对过的本地会话日志取得的每个 Run 的输入、输出和总 Token 数。适配器通过 ACP 核对会话和消息范围，按消息 ID 使用最后一次写入。macOS 回环验收覆盖 Web Host 重启后的续接、工具调用重复写入和 Codely 异常退出。证据不足时显示未知。[实现与验收](tasks/dsh-taskboard-codely-usage-ledger/handoff.md)。

## 2026-12-05 Codely 本地日志用量

同一 Codely 会话的两次普通 Run 通过工作台回执、ACP 历史消息 ID 和本地日志位置准确区分，用量分别为 166 和 328 Token。工具调用样本存在重复消息写入，且当前历史核对未获得检查点。[归属验收](tasks/dsh-taskboard-codely-local-usage/handoff.md)。

## 2026-12-05 Codely 用量转发复验

Codely 1.0.0-nightly.53 两次请求流式用量。回环模型返回输入 137、输出 29、总计 166。ACP 回执仅有结束原因，工作台显示未知。[验收记录](tasks/dsh-taskboard-codely-usage-probe/handoff.md)。

## 2026-12-04 Mac 外部执行器用量

Codex 已完成轮次的输入、输出和总 Token 数可在对应 Run 的原生工具活动中查看。macOS 验证线程续接、Host 重启及业务备份恢复。新建 ACP Session 在响应含可归属计数时显示计数，当前 Codely 实机夹具缺少计数时显示未知。[验收与交接](tasks/dsh-taskboard-executor-usage/handoff.md)。

## 2026-12-04 Mac 工作台执行用量

启用 SDK 请求记账后，工作台能按执行记录查看实际模型路线、请求结果、用量来源及 Token 口径。两次 Run 共用同一 SDK Session，macOS 重启 Host 后仍各自显示独立用量。[验收与交接](tasks/dsh-taskboard-run-usage/handoff.md)。

## 2026-12-04 Mac 工作台任务预算

启动确认页显示任务修复次数和所选 SDK 路由的请求次数。单次请求用尽后，Mac 重启 Web Host 并打开同一任务的新 Session 启动窗口，浏览器仍显示剩余零次。其他任务保有独立额度。[验收与交接](tasks/dsh-taskboard-budget-display/handoff.md)。

## 2026-12-03 Mac 重启回执恢复

macOS arm64 已通过 P2-04 的丢回执恢复验收。Web Host 重启后找回原回执，原任务只写入一次。仍在运行的子进程保有目录租约，退出后排队任务执行一次。[本机验收记录](tasks/dsh-p2-macos-receipt-recovery/handoff.md)。

## 2026-12-03 Windows 重启自动对账

Windows 11 x64 实机验收覆盖 Web Host 强制退出、SDK 与 PowerShell 工具进程清理、原 Session 回执回补以及队列接续。旧 Run 缺少标识、标识来自其他 Windows 安装或退出凭据缺失时，目录租约继续保留。[Windows 对账交接](tasks/dsh-p2-windows-process-scope/handoff.md)。

## 2026-12-03 任务预算和计划版本

P2-06 的任务修复预算和 SDK 请求预算已通过单机验证。未领取的修复取消时不计次数，已领取的修复跨重启计数。同一任务更换 SDK Session 后仍沿用配置的请求预算。P2-07 的 Run 规格及交接引用原工作流的需求版本，Windows 验证了分阶段退回、人工接受和恢复。[任务预算](tasks/dsh-p2-task-budgets/handoff.md)和[计划版本](tasks/dsh-p2-plan-revision/handoff.md)。

## 2026-12-02 封存交付引用与重启核对

P2-03 已通过单机工作台验收。操作者可在 SDK Run 启动前选择上次交付的文件与检查引用，并在恢复后核对已确认的 TaskSpec。P2-04 新增独立的原 Session 回执核对。Windows 实机验证 Host 重启后能读回原轮次且未重复派发。[交付引用](tasks/dsh-p2-delivery-artifacts/handoff.md)和[重启核对](tasks/dsh-p2-run-input-reconciliation/handoff.md)。

## 2026-12-02 单机项目记忆与上下文

P2-01 和 P2-02 的单机交付已完成。Chat 和工作台共用历史文本裁剪。启动新 SDK Session 时可选入上次 Run 的历史片段，和项目记忆、材料一起预览。当前模型预算限制新增输入，确认后的片段、来源位置和表层替换代次随 Run 保存。浏览器验收覆盖文件缺失、位置错配、预览后内容变化、目标模型变更和备份读回。[验收与交接](tasks/dsh-p2-project-context-completion/handoff.md)。

G2 参考机性能复测、人工验收后的私有业务备份跨设备复核和远程节点验收等待所需资源。草稿 PR 暂缓。[主计划的工作台清单](../docs/workflows/DSH_IMPLEMENTATION_PLAN.zh.md#1210-taskboard-增量-checklist)。

## 2026-12-02 Windows PC 工作台验收

Windows x64 从锁定依赖构建通过，当前工作台 17 项 Web 用例、158 项 Host 与 Session 测试以及四项停止和权限探针通过。独立 Windows Web Host 恢复 Mac 导出的团队测试备份，保留两位编辑者的历史署名。接收端重新发放的只读账号可读且写入被拒绝。[Windows 验收与平台限制](tasks/dsh-taskboard-windows-current/handoff.md)。

## 2026-12-02 项目记忆

工作台可保存项目记忆，并在启动 Run 前预览和勾选当前版本。确认后保存的文本随正式 SDK 派发，在运行历史和备份恢复后仍可查看。事务拒绝已经过期的确认。浏览器专项覆盖未勾选时省略记忆、项目隔离和团队权限。[验收与交接](tasks/dsh-p2-project-memory/handoff.md)。

## 2026-12-02 SDK Run 输入预览

工作台在入队前显示新增 SDK 消息的字节数和目标模型预算，并可展开查看正文。前序检查点随确认保存。浏览器核对了超限拒绝、预览后材料被替换时拒绝、原 Session 续接、历史回读与备份恢复。[验收与交接](tasks/dsh-p2-run-context/handoff.md)。

## 2026-12-01 单机完整链路复验

macOS 本机构建的 40 项工作台端到端测试全部通过。当前产物四次独立安装，9 项覆盖交付、备份、SDK 续接和执行器接手的场景通过。沿用 TBOARD-09 的真实 OpenAI 编码证据。G2 参考机性能为待验项。[本机验收与后续范围](tasks/dsh-p1-single-machine-acceptance/handoff.md)。

## 2026-12-01 压缩续接与人工验收复验

SDK 遇到上下文溢出时压缩历史并重试，Host 重启后可再次授权续接，同时保留原 Run 的 TaskSpec 和回执。[独立安装与重启证据](tasks/dsh-p1-run-compaction-recovery/handoff.md)。等价的人工接受请求返回同一回执，第二个本机浏览器的交付窗口同步决定。[回执复验](tasks/dsh-p1-review-command-concurrency/handoff.md)与[双浏览器验收](tasks/dsh-p1-multi-browser-review/handoff.md)。

最终 macOS 包集通过独立安装的续接、备份、审核和停止接手。OpenAI 配置使用环回 Responses 端点复验跨任务凭据共享及显式重试。[包集与场景](tasks/dsh-p1-workbench-packed-followup/handoff.md)与[配置复验](tasks/dsh-p1-workbench-openai-followup/handoff.md)。

## 2026-12-01 历史上下文与分叉

历史表层读取返回同一日志位置的模型配置观测和表层替换次数。6000 条合成消息的最新表层读取在去除重复复制后由 32.9 降至 18.0 毫秒，完整引用的输出摘要一致。七事件窗口为 13.4 → 0.054 毫秒，归一化结果一致。[事件窗口复测](tasks/dsh-p1-event-read-copies/handoff.md)。[读取复测](tasks/dsh-p1-current-surface-read/handoff.md)和[位置元数据](tasks/dsh-p1-context-position-metadata/handoff.md)。浏览器分叉不改动父会话日志，子会话不会重跑旧工具。[分叉验收](tasks/dsh-p1-fork-history-isolation/handoff.md)。

## 2026-12-01 工作台 Run 的 Session 记录

从当前或以往 Run 打开已保存的输入，可核对该次 Session、回执和最近事件。备份未包含原 Session 文件时，窗口注明该状态。已在真实 Web Host 验证历史输入、双向执行器接手、退回及再次人工验收。[验收和交接](tasks/dsh-p1-run-session-facts/handoff.md)。

## 2026-12-01 长会话引用

按序列化字节数淘汰旧消息，保留原有检查点、最新输入与遗漏统计。1800 条合成消息的完整本机引用准备中位数从 1.16 秒降为 12.7 毫秒，前后输出相同。[基线、复测与交接](tasks/dsh-p1-reference-preview-cost/handoff.md)。

## 2026-12-01 独立安装包复验

从当前分支构建的 macOS arm64 0.1.7-rc.2 包集完成四次独立 npm 安装，双向接手、默认执行器、旧确认拒绝、SDK 回执归属及业务备份恢复共 9 个场景通过。G2 参考机性能继续待验。[验收与包集指纹](tasks/dsh-p1-current-packed-acceptance/handoff.md)。

## 2026-12-01 实时 Run 结果归属

工作台在收到 Run 的 SDK 回执后，使用实际领取该输入的轮次结果。正式 SDK 的另一个轮次先完成时，Run 会继续等待。本次回归核对目标轮次的 HTTP 400、丢回执恢复和 Codex / Codely 路径。操作者要求本步后暂停。[验证和交接](tasks/dsh-p1-run-live-turn/handoff.md)。

## 2026-11-30 会话上下文与 Run 恢复

Host 在本机和恢复归档两种情况下核对续接 Session 的已保存回执与事件位置。[续接复测](tasks/dsh-p1-local-session-continuation/handoff.md)。Host 重启后仅使用领取本次输入的轮次结果。[恢复对账](tasks/dsh-p1-run-recovery-turn/handoff.md)。

Chat 引用按最终模型的窗口设置预算。Session 查询可在后续压缩后读取保存位置的表层事件。[引用预算](tasks/dsh-p1-chat-context-route/handoff.md)和[历史读取](tasks/dsh-p1-context-position/handoff.md)。

## 2026-11-30 单机执行器接手验收

独立安装的 macOS 工作台将接手后的任务恢复到同机空白 SQLite。两次 Run 的授权和前序检查点、交付及人工决定均可核对。备份中的前序 Session 错配会拒绝恢复。Codex 交付退回后切换到 Codely，恢复后的测试交付经浏览器接受并重启，任务仍为已完成。[P2-05 验收](tasks/dsh-p2-native-handoff-restore/handoff.md)。

## 2026-11-29 接手中止 Run 的工作目录

原生执行器中止前写入的未提交改动，在同一 Host 重启后由另一执行器从原目录实际读回。后继交付保留这份文件差异。已验证 Codex→Codely 和 Codely→Codex。[双向验收](tasks/dsh-p1-taskboard-interrupted-files/handoff.md)。 启动确认及历史输入显示[前序执行器和目录](tasks/dsh-p1-taskboard-checkpoint-source/handoff.md)。目录变动后可[重新检查并授权](tasks/dsh-p1-taskboard-start-recheck/handoff.md)。

## 2026-11-29 工作台保留 SDK 失败分类

被拒的凭据、无效请求及其他已识别的 SDK 失败可在运行历史中核对。工作台保存 SDK 提供的 HTTP 状态，重启对账能从原始 Session 恢复失败。在明确重试前不会重发输入。[验证记录](tasks/dsh-p1-taskboard-sdk-failure/handoff.md)。

## 2026-11-29 运行历史的退出记录

工作台和项目交接按 Run 显示结束原因及已记录的退出观察来源。可在执行器接手后查看前一轮的记录。[说明与验证](tasks/dsh-p1-taskboard-run-outcome/handoff.md)。

## 2026-11-29 恢复备份时核对运行时和租约

同一任务换执行器后，备份恢复会拒绝错配的退出证据、未领取 Run 上的退出证据及重复或倒序的租约代次。旧记录可在没有退出证据时恢复。[任务与验证](tasks/dsh-p1-taskboard-restored-exit/handoff.md)。

## 2026-11-29 工作台默认执行器

操作者可在工作台执行设置中指定当前浏览器的默认执行器，启动时可按 Run 改选。每次授权记录实际选中的执行器。部署不提供默认执行器时，入队前须明确改选。[任务与验证](tasks/dsh-p1-taskboard-default-executor/handoff.md)。

## 2026-11-29 原生 Run 中止后接手

Codex 或 Codely 运行中均可停止。Host 确认 macOS 进程范围退出并释放原目录后，操作者可将同一任务移回待办，为另一执行器授权新 Run。SQLite 保留中止记录，新交付仍待验收。[交接与验证](tasks/dsh-p1-taskboard-interrupted-switch/handoff.md)。 后继执行期间[重放原 Run 的停止操作](tasks/dsh-p1-taskboard-stale-stop/handoff.md)已在两个方向验证。

## 2026-11-29 同一任务切换执行器

退回 Codex 交付后，在同一个任务上为 Codely 授权新 Run。Codely 收到退回意见，独立会话中的请求通过首轮专用材料标记核对。SQLite 保留两次授权、两份交付和一次人工退回，重启后第二份交付仍待验收。[交接与验证](tasks/dsh-p1-taskboard-executor-switch/handoff.md)。

## 2026-11-29 前序 Run 的交付引用

任务退回后，操作者可在下一次启动确认中核对直接前序 Run 的交付 ID、版本和快照指纹。Run 保存该引用，项目交接也会带出。前序 Run 未产生交付时，引用为空。[交接与验证](tasks/dsh-p1-taskboard-delivery-checkpoint/handoff.md)。

## 2026-11-29 跨任务复用 OpenAI 凭据

已在独立安装的 macOS 工作台中，用同一个已登录页面创建并启动两个任务。两次请求均携带 Host 提供的同一份测试密钥，使用不同的 SDK Session；测试密钥未出现在任务规格、请求正文或业务备份中。[交接与实测](tasks/dsh-p1-taskboard-shared-openai-credential/handoff.md)。

## 2026-11-29 工作台 Codely 续接

在浏览器退回 Codely 交付后，操作者可以为下一次 Run 重新授权并继续原会话。SQLite 保存两次授权及相应的会话 ID 和历史摘要。已验证第二轮收到首轮问答及退回反馈，重新交付后保持待验收，重启可恢复两轮记录。[交接与实测](tasks/dsh-p1-taskboard-codely-resume/handoff.md)。

## 2026-11-29 Codely 适配器续接

Codely 的 ACP 适配器支持按单次请求返回历史回执。已在 macOS 验证两个独立执行进程按顺序完成同一对话，第二次模型请求包含首轮问答。未知 ID、错误目录、摘要不符或过期回执均在提交模型请求前被拒绝。工作台的授权、SQLite 回执保存与再次派发待接入。[交接与实测](tasks/dsh-p1-codely-acp-history/handoff.md)。

## 2026-11-28 工作台 Codex 续接执行

在本设备上，操作者可重新授权上一次留存的 Codex 对话。工作台复核执行器与原工作目录，适配器核对原生历史的最近完成轮次。已通过浏览器完成退回、续接和再次交付，验证原生历史缺失或位置不符时模型请求数不增长。[交接与实测](tasks/dsh-p1-taskboard-codex-resume/handoff.md)。

## 2026-11-28 工作台逐次留存授权

在启动窗口选中 Codex 后，可勾选在本设备保存本次对话。工作台在当前 Run 的租约下保存原生线程和已完成轮次的 ID；执行记录绑定原项目、执行器配置和工作目录。续接前需凭此回执核对原生历史。[工作台验证与交接](tasks/dsh-p1-taskboard-codex-retention/handoff.md)。

## 2026-11-27 Codex 持久线程回执

宿主可让正式 Codex 适配器留存本轮线程。原进程退出后，独立进程已用返回的线程与轮次 ID 找回首轮答复。工作台的按 Run 授权、回执保存和续接派发仍待接入。[验证与交接](tasks/dsh-p1-codex-durable-thread/handoff.md)。

## 2026-11-25 原生会话续接验证

在本机重启执行器进程后，Codex 持久线程和 Codely 专用 ACP 扩展均找回了首轮问答。Codely 接受未知 ID 时也可返回同一个 ID，恢复必须另行核对历史。工作台继续执行新会话约束。[版本与验收结果](tasks/dsh-p1-native-resume-probe/handoff.md)。

## 2026-11-24 工作台交接

P1-10 自定义 npm / pnpm 脚本已在源码构建和独立安装的 macOS CLI 上验证。npm 检查退出 17 后须由操作者填写理由才能接受；pnpm 检查退出 0。两种交付与人工验收记录均可恢复。详见[当前交接](tasks/dsh-p1-custom-project-scripts/handoff.md)。

P1-12 的[里程碑工作流](tasks/dsh-p1-milestone-workflow/handoff.md)已通过浏览器与 SDK 验证。中间阶段接受后回到待办，退回后的下一次 Run 保留原阶段，最终接受才完成任务。

工作台启动窗口可选择部署启用的 Codex 或 Codely。两条原生路径均已在 macOS 正式 SDK 内对回环模型验证。停止占用租约的 Run 后，队列继续；交付仍须人工验收，授权可以备份恢复。[按 Run 选择执行器的交接与验证](tasks/dsh-p1-native-executor-selection/handoff.md)。当前及历史 Run 可展开[原生工具活动](tasks/dsh-p1-native-run-activity/handoff.md)，查看工具和权限计数。

Codex 和 Codely 的原生工具均在单独工作树中完成了获准写入与拒绝写入验收。验收页可查看对应 Run 的真实 Git 差异，交付继续等待人工决定。[验证记录](tasks/dsh-p1-native-file-evidence/handoff.md)。

## 2026-11-23 工作台交接

P1-11 已在本地独立安装的 CLI 上验证人工退回、显式授权一次修复及再次验收。初次构建退出 17，修复后同一检查退出 0。审查请求、操作者编辑的反馈、两份交付及两次人工决定可分别追溯。模型端点使用本地夹具。详见[交接记录](tasks/dsh-p1-reviewed-repair/handoff.md)。

用户要求在本步后暂停，写入权已释放。恢复时先核对主计划 P1-10 的自定义 npm / pnpm 检查脚本范围。TBOARD-11 的设备验收、G2 参考机复测和草稿 PR 按原约定保留。以下为 11 月 2 日阶段记录。

## 工程目标

按 vNext.4 计划把 ChatGPT 系能力接入 DeepSeek Harness 作为可控的模型 Provider 与执行器：政策与费用门禁（QR 系列）、SIWC 登录链路、显式意图路由、Web ChatGPT Provider 验证，最终收敛到 P1/V0 的任务化产品闭环与后续多机执行（P2/P3）。

## 已完成（均有任务记录与验证证据）

P0 基线与可行性（2026-10-30 收尾，6 项全 DONE，Gate 0 通过）：仓库审计与能力对照（P0-01）、MockModel Gateway 正常流/工具调用/失败/断流 78 项测试（P0-02）、OpenAI 路线可行性（API Key 按用户要求免测；SIWC 独立探测完成，P0-03）、Codely 本机执行器探测含 ACP 握手（P0-04）、Codex 本机 app-server 探测 71 项测试（P0-05）、实施基线与 proposed ADR（P0-06）。证据在 .ai/tasks/dsh-p0-baseline、dsh-p0-status、dsh-p0-siwc、dsh-p0-executor-probes 及 docs/legacy/dsh/spikes/。

计划整合（CG-00 DONE）：新旧计划审计合并、vNext.4 增量、Gap Matrix 与文档验收；后续按 QR/VN4 编号推进。

Provider 政策与意图路由（QR-01 DONE；QR-03 PARTIAL）：LlmProviderInfo.policy、usageSource 分类（SIWC 为 work_codex_shared、Web 为 chatgpt_web_unofficial、官方网页为 chatgpt_regular）、能力三态与 unknown 余额语义、pi-ai 政策配置（QR-01，三个任务 dsh-p1-provider-policy / dsh-p1-provider-config / dsh-p1-intent-routing）；opt-in 的 chat/plan/review/execute 显式 Provider/model 路由、能力不匹配拒绝、失败不隐式跨路线已实现并有四个 keyless 快照（snapshots/sdk/intent-routing-chat / -plan / -execute / -review）。QR-03 剩余：QR-02 双模式接入、精确模型能力匹配与完整 Gate。

Web ChatGPT Provider 验证（WB-01 / VN4-06 DONE，2026-11-01 至 11-02）：受限验证准入 LlmValidationAdmission 绑定隔离 home、单一 gated 路线、模型允许表、到期与准备预算，失败尝试同样消费预算，替换不续额、撤销阻止已准备调用（118 项聚焦测试 + keyless 快照 web-validation-admission）；独立 Bun worker 复用参考 transport 进程内 handler（不启动其禁止的 Responses listener），桥接 Adapter fixture 把 worker NDJSON 映射为 DSH 流协议并保持 commentary/最终文本/错误/取消区别；经用户批准完成一次真实浏览器请求：唯一标记精确回显、Responses completed、真实 usage（参考 estimated 口径）、无本地工具、干净清理。生产默认门禁全程保持有效。证据在 .ai/tasks/dsh-web-provider-poc/（含 evidence/ 与 summary.md）。

协作与流程：WORKFLOW 增量 Checkpoint 规范与 Codex 五小时额度停止线合入（dsh-incremental-handoff DONE）；共享 Memory 沉淀了参考 transport 约束、built 运行时 type-stripping/patch 路径解析、console 噪音等工程结论。

## 已经可以使用

产品本体照常可用：dsh web（默认 3080 端口）、Electron 桌面、headless 一次性执行、TypeScript/Python SDK 等既有功能本轮未改动，全部照旧。

本轮工程新增、现在即可使用的能力：Provider 政策解析与 gated 生产门禁（普通注册对 chatgpt_web_unofficial 一律拒绝，负向探测有证据，生产安全语义已在运行时生效）；显式意图路由（opt-in chat/plan/review/execute 的显式 Provider/model 选择与能力校验，失败不隐式跨路线）；受限验证准入 API（registerAdapter 的可选授权参数，在隔离 Harness home 里可立即用于受控 Web 真实验证）；Web PoC 桥与验证驱动（.ai/tasks/dsh-web-provider-poc/artifacts/ 的 worker、适配器层 18 项检查与运行时 Mock/真实请求驱动脚本，可复用做后续受控验证，前置为参考 launcher 运行且已登录、用户批准、maxCalls=1 准入）；测试与回归基建（llm-mock-server 24 种行为、llm-retry transport 恢复套件、五个新增 keyless 快照进 CI 可回放）。

实验性可用、未过产品验收（可试用，不承诺产品级）：chatgpt-plan 实验包与 SIWC 登录链路——SIWC 独立探测已完成，SIWC UI 产品集成任务（dsh-siwc-ui）仍为 IN_PROGRESS，VN4-05 的三条产品链未验收。

明确不可用（边界）：Web Provider 未产品化（无 UI、无配置入口、无 Session 级取消；shipped profile 中 Web 路线保持 gated，开放需 M2 产品化与生产准入决策）；费用与预算系统未建（QR-02/QR-04/QR-05/QR-06 均 TODO，CG1 Gate 未实施）；V0 产品闭环未达成（P1-01..12 为既有源码基础 PARTIAL，P1-13 TODO，统一 TaskSpec/Task API/Task UI 未闭环，V0 Gate 未过）；P2 记忆与 Artifact、P3 多机执行未启动；VN4-10 Codex Native Host BLOCKED。

## 证据索引

P0 基线与探测：.ai/tasks/dsh-p0-baseline/、dsh-p0-status/、dsh-p0-siwc/、dsh-p0-executor-probes/。Provider 政策与路由：.ai/tasks/dsh-p1-provider-policy/、dsh-p1-provider-config/、dsh-p1-intent-routing/。SIWC 产品集成（进行中）：.ai/tasks/dsh-siwc-ui/。Web Provider 验证：.ai/tasks/dsh-web-provider-poc/（任务四文件 + evidence/ + summary.md）。共享规则：.ai/tasks/dsh-incremental-handoff/。历史规划与审计：.ai/tasks/dsh-chatgpt-plan-update/、dsh-vnext4-audit/、docs/legacy/。

## 11 月 2 日的状态与下一步候选

Git：分支 codely_bridge 领先 origin 3 个 commit（含本轮两个新提交），未推送；工作区仅剩用户个人 .codely-cli/settings.json 未提交。环境：隔离 DEV launcher 运行中（本机 pid 66262，登录态经 2026-11-02 真实请求验证有效）；参考源码、Bun 工具与私有浏览器数据均在忽略目录，不随 git 提交。

下一步候选（由用户决定优先级）：QR-02（Auth/Provider/Executor/费用来源分离，QR-03 完整 Gate 的前置）→ QR-03 收尾 → CG1 Gate；或按第 15 节推进 Web Provider 的 M2 产品化与生产准入申请；或继续 dsh-siwc-ui 的 SIWC 产品集成；或回补 P1/V0 产品闭环（TaskSpec、统一 Task API 与验收 UI）。
