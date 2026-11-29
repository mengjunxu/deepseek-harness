/** Labels for the project member sign-in form and task view. */
const en = {
  title: 'Team taskboard', signIn: 'Sign in', key: 'Member key', signOut: 'Sign out', choose: 'Choose a project',
  denied: 'Access denied. Check your member key and project role.', conflict: 'Task changed. Refresh before editing.',
  failed: 'Could not load or save. Try again.', reload: 'Refresh', save: 'Save requirements', comment: 'Add comment',
  riskLevel: 'Risk level', unspecified: 'Unspecified', low: 'Low', medium: 'Medium', high: 'High',
  workflow: 'Workflow', 'task.quick.v1': 'Quick task · v1', 'task.standard.v1': 'Standard task · v1',
  'task.milestone.v1': 'Milestone plan · v1', milestoneSteps: 'Stage goals (one per line)', steps: 'Optional steps (one per line)',
  constraints: 'Constraints', description: 'Goal', name: 'Task title', acceptance: 'Acceptance criteria (one per line)', empty: 'No visible tasks.',
  projects: 'Projects', operator: 'Operator', runtime: 'Run', member: 'Member', viewer: 'Viewer', editor: 'Editor', signedIn: 'Account',
  backlog: 'Backlog', todo: 'To do', in_progress: 'In progress', in_review: 'In review', blocked: 'Blocked', done: 'Done', canceled: 'Canceled',
}
const zh: Record<keyof typeof en, string> = {
  title: '团队任务看板', signIn: '登录', key: '成员密钥', signOut: '退出登录', choose: '选择项目', denied: '访问被拒绝，请核对成员密钥和项目角色。',
  conflict: '任务已变更，请刷新后再编辑。', failed: '读取或保存失败，请重试。', reload: '刷新', save: '保存需求', comment: '添加评论',
  riskLevel: '风险等级', unspecified: '未指定', low: '低', medium: '中', high: '高',
  workflow: '工作流', 'task.quick.v1': '快速任务 · v1', 'task.standard.v1': '常规任务 · v1',
  'task.milestone.v1': '里程碑计划 · v1', milestoneSteps: '阶段目标（每行一项）', steps: '执行步骤（可选，每行一步）',
  constraints: '约束', description: '目标', name: '任务标题', acceptance: '验收标准（每行一项）', empty: '暂无可见任务。', projects: '项目', operator: '操作者', runtime: '执行', member: '成员',
  viewer: '只读成员', editor: '编辑者', signedIn: '账号', backlog: '储备', todo: '待办', in_progress: '进行中', in_review: '待验收',
  blocked: '阻塞', done: '完成', canceled: '已取消',
}

/** Project member labels keyed by the Web page locale. */
export const memberLocales = { en, zh }
