# DeepSeek Harness — Antigravity Agent Rules (`GEMINI.md`)

本文件是 Antigravity 在 DeepSeek Harness (`dsh`) 仓库中的入口规则文档，与自动加载的 [AGENTS.md](AGENTS.md) 共同生效。

**[AGENTS.md](AGENTS.md) 是本仓库唯一的权威工程规则来源**（包含目录结构、命令清单、代码约定、类型安全、测试与 PR 规范）。本文件仅补充 Antigravity 接入共享协作流程、工具分工、上下文预算与本地执行约束；如与 [AGENTS.md](AGENTS.md) 或已确认的正式决策冲突，以 [AGENTS.md](AGENTS.md) 及 [.agents/notes/implemented/](.agents/notes/implemented/) 为准，不在本文件复制或维护平行规则体系。

## 1. 共享多 Agent 协同协议

本仓库由多个 Agent 协同开发，Antigravity 与 Codex、Codely 共同遵循 [AGENTS.md 共享入口规则](AGENTS.md#shared-agent-development-instructions) 与 [.ai/WORKFLOW.md](.ai/WORKFLOW.md)，共享同一套架构索引、长期记忆和任务交接记录。

- **普通问答**：按需读取最小上下文，不强制加载全部 `.ai/` 文档，也不因普通问答修改 `.ai/` 文件。
- **开始开发前**：读取 [.ai/WORKFLOW.md](.ai/WORKFLOW.md)；执行 `git status --short --branch` 与 `git log -1 --oneline` 核对真实分支、HEAD、已跟踪 Diff 与未跟踪文件；定位或按 [.ai/templates/](.ai/templates/) 创建 `.ai/tasks/<task-id>/` 并读取 `task.md`、`plan.md`、`handoff.md`；确认旧写入者（Codex / Codely / Antigravity）已停止且工作区无写入冲突后，以 `Antigravity` 身份登记单一写入权并将任务设为 `IN_PROGRESS`。
- **接手与核对**：不把 `handoff.md` 视为高于代码、Git 历史和测试证据的事实；如发现记录与仓库现场不一致，先记录差异并以实际仓库证据为准。
- **增量 Checkpoint**：每完成 `plan.md` 中一个可验收步骤或阶段，先同步 `task.md`、`plan.md`、`handoff.md` 与 `log.md` 再进入下一步。验证结果严格区分 `PASS`、`FAIL`、`NOT_RUN`，并区分产品代码验证与文档验证；仅将已验证且跨任务可复用的知识写入 [.ai/MEMORY.md](.ai/MEMORY.md)。
- **正式交接**：停止新增改动，核对分支、Diff 与文件归属（单列既有或无关任务修改，不混入提交），更新交接记录后将状态设为 `HANDOFF_READY`，随后停止写入并释放写入权。
- **额度规则适用范围**：[.ai/WORKFLOW.md](.ai/WORKFLOW.md) 第 3.6 节的 Codex 7 天额度停止线仅适用于 Codex；Antigravity 不读取也不推测 Codex 额度，不伪造额度记录。

## 2. 上下文加载与规则预算

Antigravity 会在每轮会话同时内联加载根目录的 [AGENTS.md](AGENTS.md) 与本文件，并受单文件 24 KB 与总计 20,000 token 的常驻规则预算约束。

- **保持入口精简**：只在本文件保留 Antigravity 跨会话常驻所需的高频规则；任务进度写入 `.ai/tasks/<task-id>/`，长期工程知识写入 [.ai/MEMORY.md](.ai/MEMORY.md)，架构决策依据写入 [.agents/notes/implemented/](.agents/notes/implemented/)。
- **索引优先加载**：涉及架构修改前先查 [.ai/ARCHITECTURE.md](.ai/ARCHITECTURE.md) 与 [docs/architecture.md](docs/architecture.md)；排查问题前按范围检索 [.ai/MEMORY.md](.ai/MEMORY.md) 并在当前代码上复核其时效性，避免整篇无差别加载。

## 3. Antigravity 工具、Skill 与子 Agent 规范

### 3.1 仓库 Skill 优先

执行以下任务前，必须先读取 [.agents/skills/](.agents/skills/) 下对应 `SKILL.md` 并按其流程执行：

| 任务类型 | 对应 Skill |
|---|---|
| 推送前或汇报通过前选择最小检查集合 | `dsh-pre-push-checks` |
| 代码审查或 PR Review | `dsh-code-review` |
| 新增、改写或审计文档与官网内容 | `dsh-doc` |
| 注释、JSDoc、提示词与文案措辞判断 | `dsh-prose-standard` |
| 清理推理残留、审稿视角与过程叙述 | `dsh-trim-cot-leakage` |
| 修改 `packages/client` 的用户可见 UI | `dsh-client-ui-ux` |
| 录制 Web UI 交互演示 GIF（GUI PR 必需） | `record-browser-gif` |
| 编写或排查 CI 不稳定/并发测试 | `dsh-ci-test-reliability` |
| 堆叠 PR 同步与合并 | `dsh-merging-stacked-prs` |
| 新增、归档或清理 Agent Notes | `dsh-archive-agent-notes` |
| 性能 profiling、基准与优化 | `dsh-speed-up-perf` |
| 寻找并收敛冗余或死代码 | `dsh-find-simplifications` |

### 3.2 Subagent 与并行执行

- **广域只读调研**：多文件追踪或跨模块代码盘点优先委派 `research` 子 Agent，减少主上下文污染；单点精确查询直接在本会话读取。
- **Web UI 验收与交互测试**：涉及页面渲染、交互验证或演示录制时，先启动服务再委派 `browser` 子 Agent；自动化与录屏默认使用 `corepack pnpm dsh web --patch apps/web/tests/pin-browse-picker.overlay.yml` 启用页内目录选择器（测试原生目录选择器时除外）。
- **并发与单写入者**：使用 `self` 子 Agent 或 `run_workflow` 仅处理真正独立的并行切片；同一 `.ai/tasks/<task-id>/` 文档与共享代码文件保持单写入者，由主 Agent 统一汇总并更新任务状态。

### 3.3 会话 Artifact 与仓库文件分离

- 会话目录中的 Artifact 仅用于当前对话的临时方案评审、分析草稿或演练说明，不得替代 `.ai/tasks/<task-id>/`、`.agents/notes/implemented/` 或 `docs/` 中的仓库持久记录。
- 一次性脚本与中间数据写入会话 `scratch/` 目录，不写入仓库根目录或受跟踪目录。

### 3.4 验证与汇报纪律

- 按 `dsh-pre-push-checks` 运行覆盖变更面的最小验证集；不默认运行全仓测试套件，也不重复跑已通过的相同命令。
- 最终汇报必须只列出实际执行过的命令与真实结果，并按 [.ai/WORKFLOW.md](.ai/WORKFLOW.md) 第 8 节明确已完成内容、改动文件、验证结果、未完成项与风险、任务记录更新情况，以及是否需要更新 Architecture / Memory / 正式决策。

## 4. 关键环境与仓库陷阱速查

完整规则见 [AGENTS.md](AGENTS.md) 与 [CODELY.md](CODELY.md)，以下为高频易错点：

- **本地命令前缀**：本机 shell 的 `PATH` 可能不含裸 `pnpm`，优先使用 `corepack pnpm`（可通过 `corepack pnpm exec tsx ...` 或 `corepack pnpm exec vitest run <paths>` 直接运行单测与门禁脚本）。
- **前置构建与产物时序**：`typecheck`、`lint`、`doc-typecheck`、`test` 与 `doc-sync` 会先执行 Host lib / native addon 构建，期间可能重写产物；须等待这些命令完成后再运行消费构建产物的 SDK/子进程测试，或在产物已就绪时使用对应的 `*:contracts-ready` 脚本。
- **双 tsconfig 聚合面**：Host 与 Client 在 Cordis `Context` 上声明合并同名键，绝不可混入同一个 TypeScript program；仓级脚本与新包只能注册到 `tsconfig.host.json` 或 `tsconfig.client.json` 之一。
- **构建态 `.ts` 插件限制**：构建后的 `dsh` 通过 Node 原生 type stripping 加载 `.ts` 插件，不支持构造函数参数属性（如 `constructor(private readonly x: T)`），须显式声明字段并在构造函数体赋值；源码态 `dsh` 通过 `tsx/esm` 加载，链路上的模块必须保持 ESM。
- **Git 与工作区保护**：动手前必查 `git status`，绝不修改、覆盖或提交无关任务与用户已有的未提交变更；未经用户明确授权，不执行 `git reset --hard`、`git clean -fd`、push 或历史重写。
- **文档与 UI 门禁**：Markdown 段落必须单物理行（`verify-md-wrap`）、文件末尾恰好一个换行符（`git diff --check`）、使用具体直白术语且禁用隐喻与禁用词；受配对约束的文档同步更新中英文及 `.i18n.yaml`；`packages/client` 用户可见文案必须走 locale 字典（`verify-client-ui-i18n`）。

## 5. 必读索引

- 仓库权威规则：[AGENTS.md](AGENTS.md)
- 协同工作流与交接规范：[.ai/WORKFLOW.md](.ai/WORKFLOW.md)
- 架构索引与产品架构：[.ai/ARCHITECTURE.md](.ai/ARCHITECTURE.md)、[docs/architecture.md](docs/architecture.md)
- 长期工程记忆与当前计划：[.ai/MEMORY.md](.ai/MEMORY.md)、[docs/workflows/DSH_IMPLEMENTATION_PLAN.md](docs/workflows/DSH_IMPLEMENTATION_PLAN.md)
- 研发环境与构建布局：[docs/development.md](docs/development.md)、[packages/README.md](packages/README.md)、[packages/AGENTS.md](packages/AGENTS.md)
- Cordis 与防御性模式：[docs/cordis-primer.md](docs/cordis-primer.md)、[docs/defensive-patterns.md](docs/defensive-patterns.md)
- 测试与持久化变更规范：[docs/testing.md](docs/testing.md)、[docs/session-format-status.md](docs/session-format-status.md)、[docs/cookbook/reviewing-persistence-type-changes.md](docs/cookbook/reviewing-persistence-type-changes.md)
- 文档标准与决策记录：[docs/AGENTS.md](docs/AGENTS.md)、[.agents/notes/README.md](.agents/notes/README.md)
