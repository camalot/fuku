import { vi } from 'vitest'
import * as scenes from '../../app/src/commands/scenes'

export function skipSceneDelays(): void {
  const runScene = scenes.runScene
  vi.spyOn(scenes, 'runScene').mockImplementation((io, steps) =>
    runScene({ ...io, sleep: () => Promise.resolve() }, steps),
  )
}
