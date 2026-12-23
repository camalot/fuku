/// <reference types="vite/client" />

import type { Command } from '../../terminal/types'

export const games: Command[] = []
const modules = import.meta.glob<Record<string, unknown>>(['./*.ts', '!./index.ts'], { eager: true })
for (const file of Object.values(modules)) {
  const game = Object.values(file).find(
    exported => typeof exported === 'object' && exported !== null && 'name' in exported,
  )
  if (game) {
    games.push(game as Command)
  }
}
