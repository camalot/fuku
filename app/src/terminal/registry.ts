import type { Command } from './types';

const NAME_RE = /^[a-z][a-z0-9._-]*$/;

/** Holds every command the terminal knows about. */
export class CommandRegistry {
  private readonly commands = new Map<string, Command>();

  register(...commands: Command[]): this {
    for (const command of commands) {
      if (!NAME_RE.test(command.name)) {
        throw new Error(`Invalid command name: "${command.name}"`);
      }
      if (this.commands.has(command.name)) {
        throw new Error(`Command already registered: "${command.name}"`);
      }
      this.commands.set(command.name, command);
    }
    return this;
  }

  get(name: string): Command | undefined {
    return this.commands.get(name);
  }

  has(name: string): boolean {
    return this.commands.has(name);
  }

  /** All commands, sorted by name. */
  list(): Command[] {
    return [...this.commands.values()].sort((a, b) => (a.name < b.name ? -1 : 1));
  }
}
