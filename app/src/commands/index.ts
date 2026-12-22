import { CommandRegistry } from '../terminal/registry';
import type { Command } from '../terminal/types';
import { exit, login, logout, reboot, su, sudo } from './accounts';
import { basic } from './basic';
import { chat } from './chat';
import { clear, date, echo, history, uname, which, whoami } from './core';
import { crt, font, theme } from './display';
import { cat, cd, ls, pwd } from './filesystem';
import { help } from './help';
import { neofetch } from './neofetch';
import { motd, status, telnet, telnetWrappers } from './network';

/**
 * Every command shipped with the site. To add one: write it in this folder
 * (see docs/adding-commands.md) and add it to this list.
 */
export const defaultCommands: readonly Command[] = [
  // shell
  help,
  cd,
  history,
  echo,
  clear,
  which,
  login,
  logout,
  exit,
  // files
  ls,
  cat,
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
  // display
  theme,
  font,
  crt,
];

export function createRegistry(extra: readonly Command[] = []): CommandRegistry {
  return new CommandRegistry().register(...defaultCommands, ...extra);
}
