import { stat } from 'node:fs/promises'
import fastifyStatic from '@fastify/static'
import fastifyWebsocket from '@fastify/websocket'
import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify'
import { chatRoutes } from './routes/chat'
import { fsRoutes } from './routes/fs'
import { healthRoutes } from './routes/health'
import { telnetRoutes, type TelnetOptions } from './routes/telnet'

/**
 * Build the Fastify app without starting it, so tests can use `app.inject()`.
 * To add an API area: write a plugin in ./routes and register it below.
 */
export async function buildServer(
  options: FastifyServerOptions = {},
  staticDir?: string,
  telnetOptions: TelnetOptions = {},
): Promise<FastifyInstance> {
  if (staticDir && !(await stat(staticDir)).isDirectory()) {
    throw new Error(`Static frontend path is not a directory: ${staticDir}`)
  }

  const app = Fastify(options)

  await app.register(fastifyWebsocket, { options: { maxPayload: 16 * 1024 } })
  await app.register(healthRoutes, { prefix: '/api' })
  await app.register(fsRoutes, { prefix: '/api' })
  await app.register(telnetRoutes, { prefix: '/api', ...telnetOptions })
  await app.register(chatRoutes, { prefix: '/api' })

  if (staticDir) {
    await app.register(fastifyStatic, { root: staticDir })
  }

  return app
}
