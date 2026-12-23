import { SITE } from '../meta'
import { BASIC_DEMOS } from './basic-demos'
import { type VfsDir, type VfsNode } from './vfs'

const dir = (children: Record<string, VfsNode> = {}, owner?: string): VfsDir => ({
  type: 'dir',
  children,
  ...(owner === undefined ? {} : { owner }),
})
const file = (content: string, owner?: string): VfsNode => ({
  type: 'file',
  content,
  ...(owner === undefined ? {} : { owner }),
})

const MOTD = `
 ███████╗██╗   ██╗██╗  ██╗██╗   ██╗
 ██╔════╝██║   ██║██║ ██╔╝██║   ██║
 █████╗  ██║   ██║█████╔╝ ██║   ██║
 ██╔══╝  ██║   ██║██╔═██╗ ██║   ██║
 ██║     ╚██████╔╝██║  ██╗╚██████╔╝
 ╚═╝      ╚═════╝ ╚═╝  ╚═╝ ╚═════╝

 Welcome to ${SITE.name}. There is no mouse. There is only the shell.

   help      list the commands
   ls / cd   look around the filesystem
   telnet    reach other corners of the old internet
   theme     change the phosphor color

`

const README = `Welcome, guest.

This is a toy operating system that lives in your browser tab.
Everything here is a command. Start with:

  help
  ls /bin
  cat /etc/motd
  telnet

Some of it is real, some of it is a stub (see docs/deferred in the repo).
`

/**
 * The filesystem image shipped with the site. The API serves it at /api/fs/tree,
 * and the app falls back to this same image if the API is unreachable.
 *
 * Executables in the bin directories are NOT listed here: the app installs one for
 * every registered command at boot (see app/src/terminal/install.ts).
 */
export function createDefaultTree(): VfsDir {
  return dir({
    bin: dir(),
    sbin: dir(),
    usr: dir({
      bin: dir(),
      games: dir(),
      local: dir({ bin: dir() }),
      share: dir({ basic: dir(BASIC_DEMOS) }),
    }),
    etc: dir({
      motd: file(MOTD),
      hostname: file(`${SITE.hostname}\n`),
      'os-release': file(`NAME="FUKU/OS"\nVERSION="${SITE.version}"\nID=fuku\nHOME_URL="https://fuku.io"\n`),
    }),
    home: dir({
      guest: dir(
        {
          'README.txt': file(README, 'guest'),
          '.plan': file('Wondering what to build next.\n', 'guest'),
          '.profile': file('# nothing to see here yet\n', 'guest'),
        },
        'guest',
      ),
    }),
    var: dir({ log: dir() }),
    tmp: dir(),
    opt: dir(),
  })
}
