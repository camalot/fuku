import { CommandRegistry } from '../terminal/registry'
import type { Command } from '../terminal/types'
import { exit, login, logout, reboot, su, sudo } from './accounts'
import { basic } from './basic'
import { chat } from './chat'
import { clear, date, echo, history, uname, which, whoami } from './core'
import { alias, env, exportCommand, sh, source, unset } from './environment'
import { crt, font, theme } from './display'
import { cat, cd, cp, ls, mkdir, mv, pwd, rm, touch } from './filesystem'
import { help, man } from './help'
import { neofetch } from './neofetch'
import { motd, status, telnet, telnetWrappers } from './network'
import { grep, head, sort, tail, wc } from './streams'
import { joshua, otv } from './fun'

import { games } from './games'

/**
 * Every command shipped with the site. To add one: write it in this folder
 * (see docs/adding-commands.md) and add it to this list.
 */
export const defaultCommands: readonly Command[] = [
  // shell
  help,
  man,
  cd,
  history,
  env,
  exportCommand,
  unset,
  alias,
  source,
  sh,
  echo,
  clear,
  which,
  login,
  logout,
  exit,
  // files
  ls,
  cat,
  mkdir,
  touch,
  rm,
  cp,
  mv,
  grep,
  head,
  tail,
  wc,
  sort,
  pwd,
  // system
  whoami,
  uname,
  date,
  motd,
  status,
  neofetch,
  su,
  sudo,
  reboot,
  // network, games & programs
  telnet,
  ...telnetWrappers,
  chat,
  basic,
  ...games,
  joshua,
  otv,
  // display
  theme,
  font,
  crt,
]

export function createRegistry(extra: readonly Command[] = []): CommandRegistry {
  return new CommandRegistry().register(...defaultCommands, ...extra)
}
