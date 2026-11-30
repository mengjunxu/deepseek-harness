/** Queue an independent turn before the Taskboard input reaches the SDK driver. */
import { randomUUID } from 'node:crypto'

export function apply(ctx, config) {
  ctx.on('agent/inbox/inserted', ({ agent, message }) => {
    if (!message.content.some(block => block.type === 'text' && block.text.includes(config.taskGoal))) return
    agent.inbox.prepend('next-turn', {
      ...message, id: randomUUID(), content: [{ type: 'text', text: config.earlierGoal }],
    })
  })
}
