/** Observe the SDK Job after its Host exits and certify it only after all members exit. */
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { writeFileSync } from 'node:fs'
import { isAbsolute } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { joinNamedWindowsJob, watchNamedWindowsJob, watchWindowsProcess } from '@deepseek-ai/dsh-win32-process'

async function joined(name, command, args) {
  joinNamedWindowsJob(name)
  const [code] = await once(spawn(command, args, { stdio: 'inherit', windowsHide: true }), 'exit')
  return code ?? 1
}

async function watch(name, receipt, command, args) {
  const job = watchNamedWindowsJob(name)
  try {
    const owner = watchWindowsProcess(process.ppid)
    const launcher = fileURLToPath(import.meta.url)
    try {
      const worker = spawn(process.execPath, [...process.execArgv, launcher, 'join', name, command, ...args], { stdio: 'inherit', windowsHide: true })
      let stopping = false
      const checkOwner = () => {
        if (stopping || (process.connected && !owner.exited())) return
        stopping = true
        worker.kill('SIGKILL')
      }
      const poll = setInterval(checkOwner, 100)
      try {
        const [code] = await once(worker, 'exit')
        let terminated = false
        while (!job.empty()) {
          if (stopping && !terminated) {
            job.terminate()
            terminated = true
          }
          await delay(20)
        }
        // The joiner has exited and no remaining process can add a member.
        writeFileSync(receipt, name, { flag: 'wx', flush: true })
        return code ?? 1
      } finally { clearInterval(poll) }
    } finally { owner.close() }
  } finally {
    job.close()
    if (process.connected) process.disconnect()
  }
}

const [mode, name, argument, ...args] = process.argv.slice(2)
if (!/^Global\\ai\.deepseek\.dsh\.sdk\.[a-f0-9-]{36}$/.test(name) || !argument) throw new Error('invalid Windows SDK relay launch')
if (mode === 'join') process.exitCode = await joined(name, argument, args)
else if (mode === 'watch' && process.connected && isAbsolute(argument) && args[0]) {
  process.exitCode = await watch(name, argument, args[0], args.slice(1))
} else throw new Error('invalid Windows SDK watcher launch')
