import { VfsError } from '@fuku/shared'
import { ApiError } from '../api/client'
import type { Io } from '../terminal/types'

/** Print an API failure in a consistent way. Returns an exit code. */
export function reportApiError(io: Io, command: string, err: unknown): number {
  if (err instanceof ApiError) {
    io.error(`${command}: ${err.status === 0 ? 'cannot reach the fuku API (offline?)' : err.message}`)
  } else {
    io.error(`${command}: ${err instanceof Error ? err.message : String(err)}`)
  }
  return 1
}

const VFS_MESSAGES: Record<string, string> = {
  ENOENT: 'No such file or directory',
  ENOTDIR: 'Not a directory',
  EISDIR: 'Is a directory',
  EINVAL: 'Invalid argument',
  EACCES: 'Permission denied',
  EEXIST: 'File exists',
  ENOTEMPTY: 'Directory not empty',
}

/** Turn a VfsError into the classic "No such file or directory" wording. */
export function vfsMessage(err: unknown): string {
  if (err instanceof VfsError) return VFS_MESSAGES[err.code] ?? err.code
  return err instanceof Error ? err.message : String(err)
}
