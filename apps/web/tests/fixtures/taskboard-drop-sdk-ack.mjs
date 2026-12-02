/** Withhold one SDK prompt reply or failed turn notification after it reaches the output transport. */
import { writeFileSync } from 'node:fs'

export function apply(ctx, config) {
  const output = process.stdout
  const write = output.write
  let dropped = false
  ctx.effect(() => {
    output.write = function (chunk, ...args) {
      if (!dropped && typeof chunk === 'string' && chunk.startsWith('{"jsonrpc":"2.0",')) {
        const { result, method, params } = JSON.parse(chunk)
        const marker = config.dropFailedTurn
          ? method === 'session.event' && params?.event?.type === 'turn/end' && params.event.data.reason.kind === 'error' && params.sessionId
          : result?.messageId
        if (typeof marker === 'string') {
          dropped = true
          try {
            writeFileSync(config.marker, marker, { flag: 'wx' })
            if (config.pidFile) writeFileSync(config.pidFile, String(process.pid), { flag: 'wx' })
            if (!config.keepReply) return true
          } catch (error) {
            if (error.code !== 'EEXIST') throw error
          }
        }
      }
      return write.call(this, chunk, ...args)
    }
    return () => { output.write = write }
  })
}
