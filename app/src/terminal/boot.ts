import { createDefaultTree, SITE, type VfsDir } from '@fuku/shared'
import type { ApiClient } from '../api/client'
import type { Io } from './types'

/** Print a status line: `label ... [ OK ]`, with a pause for effect. */
async function step(io: Io, label: string, run: () => Promise<string>): Promise<void> {
  await io.sleep(120)
  const result = await run()
  // Tone is per line, so print the whole line at once to colour warnings.
  io.writeln(`${label.padEnd(28, '.')} ${result}`, result.includes('WARN') ? 'error' : 'normal')
}

/**
 * The fake power-on sequence. It also does real work: it checks the API and
 * mounts the filesystem image, falling back to the bundled image if the API is down.
 * `user` is announced as the automatic login. Returns the filesystem tree to mount.
 */
export async function runBoot(io: Io, api: ApiClient, user: string): Promise<VfsDir> {
  // Start the real requests now so they overlap with the animation.
  const health = api.health().then(
    () => true,
    () => false,
  )
  const tree = api.fsTree().then(
    r => r.root,
    () => null,
  )

  io.writeln(`FUKU.IO BIOS v${SITE.version}`, 'bright')
  io.writeln('(C) 1986-2026 Fuku Systems. All rights imaginary.')
  io.writeln()
  await io.sleep(250)

  io.write('Memory test: ')
  for (const kb of [128, 256, 384, 512, 640]) {
    io.write(`${kb}K `)
    await io.sleep(110)
  }
  io.writeln('OK', 'bright')

  await step(io, 'Detecting /dev/hda0', async () => '[ OK ]')
  await step(io, 'Bringing up uplink', async () =>
    (await health) ? '[ OK ]' : '[ WARN ] API unreachable, running offline',
  )

  let root = await tree
  await step(io, 'Mounting /', async () => {
    if (root) return '[ OK ]'
    root = createDefaultTree()
    return '[ WARN ] using bundled image'
  })
  await step(io, 'Starting services', async () => '[ OK ]')

  io.writeln()
  io.writeln(`${SITE.name} (FUKU/OS ${SITE.version}) tty1`, 'dim')
  io.writeln(`login: ${user} (automatic)`, 'dim')
  await io.sleep(250)
  return root ?? createDefaultTree()
}
