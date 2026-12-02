/** Recoverable Windows Job names and observations in the local kernel namespace. */
import { createHash } from 'node:crypto'
import { WAIT_TIMEOUT } from './abi.ts'
import { extendWin32ProcessBindings, isNullPtr, throwLastError, type NativePtr } from './ffi.ts'
import { closeHandleChecked, createKillOnCloseJob, isJobEmpty, terminateJob } from './process.ts'

let cachedBindings: ReturnType<typeof createBindings> | undefined

function createBindings() {
  return extendWin32ProcessBindings(({ bind, kernel32, advapi32 }) => ({
    openJob: bind(kernel32, 'OpenJobObjectW', 'void *', ['uint32_t', 'int', 'str16']) as
      (access: number, inherit: number, name: string) => NativePtr | null,
    currentProcess: bind(kernel32, 'GetCurrentProcess', 'void *', []) as () => NativePtr,
    openProcess: bind(kernel32, 'OpenProcess', 'void *', ['uint32_t', 'int', 'uint32_t']) as
      (access: number, inherit: number, pid: number) => NativePtr | null,
    readRegistry: bind(advapi32, 'RegGetValueW', 'int', ['uintptr_t', 'str16', 'str16', 'uint32_t', 'void *', 'void *', 'void *']) as
      (key: bigint, subkey: string, value: string, flags: number, type: null, data: Buffer, size: Buffer) => number,
  }))
}

function bindings() {
  return cachedBindings ??= createBindings()
}

const jobAssignProcess = 0x0001
const jobQuery = 0x0004
const jobTerminate = 0x0008
const synchronize = 0x0010_0000
const fileNotFound = 2
const localMachine = 0xffff_ffff_8000_0002n
const registryString64 = 0x0001_0002

interface NamedJob {
  empty(): boolean
  terminate(): void
  close(): void
}

interface ProcessWatch {
  exited(): boolean
  close(): void
}

/**
 * Read the local Windows installation identity for cross-restart observations.
 * @returns a hash of the Windows registry MachineGuid.
 */
export function windowsInstallationId(): string {
  const api = bindings()
  const value = Buffer.alloc(128)
  const size = Buffer.alloc(4)
  size.writeUInt32LE(value.length)
  if (api.readRegistry(localMachine, 'SOFTWARE\\Microsoft\\Cryptography', 'MachineGuid', registryString64, null, value, size) !== 0) {
    throw new Error('Windows installation identity is unavailable')
  }
  const guid = value.toString('utf16le', 0, size.readUInt32LE()).replace(/\0+$/, '').toLowerCase()
  if (!/^[a-f0-9-]{36}$/.test(guid)) throw new Error('Windows installation identity is invalid')
  return createHash('sha256').update(guid).digest('hex')
}

/**
 * Hold the sole long-lived handle to an exclusively named Job.
 * @param name - unique Job name in the local Windows kernel namespace.
 * @returns operations bound to this exact Job handle.
 */
export function ownNamedWindowsJob(name: string): NamedJob {
  const api = bindings()
  return jobOperations(api, createKillOnCloseJob(api, name))
}

/**
 * Keep an existing Job queryable until its final member has exited.
 * @param name - exact Job already created by the launching process.
 * @returns operations held by the watcher independently of the creator's lifetime.
 */
export function watchNamedWindowsJob(name: string): NamedJob {
  const api = bindings()
  const job = api.openJob(jobQuery | jobTerminate, 0, name)
  if (isNullPtr(job)) throwLastError(api, 'OpenJobObjectW')
  return jobOperations(api, job)
}

/**
 * Observe the exit of one exact Windows process through a retained kernel handle.
 * @param pid - live process to open before starting work on its behalf.
 * @returns a nonblocking exit probe and its handle disposer.
 */
export function watchWindowsProcess(pid: number): ProcessWatch {
  const api = bindings()
  const process = api.openProcess(synchronize, 0, pid)
  if (isNullPtr(process)) throwLastError(api, 'OpenProcess')
  return {
    exited: (): boolean => {
      const result = api.waitForSingleObject(process, 0)
      if (result === 0) return true
      if (result === WAIT_TIMEOUT) return false
      throwLastError(api, 'WaitForSingleObject', 'SDK Host process')
    },
    close: () => { closeHandleChecked(api, process, 'SDK Host observation') },
  }
}

function jobOperations(api: ReturnType<typeof bindings>, job: NativePtr): NamedJob {
  return {
    empty: () => isJobEmpty(api, job),
    terminate: () => { terminateJob(api, job, 1) },
    close: () => { closeHandleChecked(api, job, 'named process Job') },
  }
}

/**
 * Join an existing Job before starting any descendants. The owner retains the Job handle.
 * @param name - exact Job already created by the launching process.
 */
export function joinNamedWindowsJob(name: string): void {
  const api = bindings()
  const job = api.openJob(jobAssignProcess, 0, name)
  if (isNullPtr(job)) throwLastError(api, 'OpenJobObjectW')
  try {
    if (api.assignProcessToJobObject(job, api.currentProcess()) === 0) throwLastError(api, 'AssignProcessToJobObject')
  } finally {
    closeHandleChecked(api, job, 'named process Job assignment')
  }
}

/**
 * Observe whether an originally created Job still exists. Access errors are inconclusive.
 * @param name - exact Job name saved by its original owner.
 * @returns present while the Job exists, including during launch or cleanup.
 */
export function namedWindowsJobPresence(name: string): 'present' | 'absent' | 'unknown' {
  const api = bindings()
  const job = api.openJob(jobQuery, 0, name)
  if (isNullPtr(job)) return api.getLastError() === fileNotFound ? 'absent' : 'unknown'
  closeHandleChecked(api, job, 'named process Job observation')
  return 'present'
}
