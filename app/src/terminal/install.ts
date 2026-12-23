import { joinPath, type Vfs } from '@fuku/shared'
import type { CommandRegistry } from './registry'

/** Put an executable in the virtual filesystem for every non-builtin command. */
export function installCommands(vfs: Vfs, registry: CommandRegistry): void {
  for (const command of registry.list()) {
    if (command.install) vfs.addExec(joinPath(command.install, command.name), command.name, command.owner, command.mode)
  }
}
