import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import { chatRoutes } from './routes/chat';
import { fsRoutes } from './routes/fs';
import { healthRoutes } from './routes/health';
import { telnetRoutes } from './routes/telnet';

/**
 * Build the Fastify app without starting it, so tests can use `app.inject()`.
 * To add an API area: write a plugin in ./routes and register it below.
 */
export async function buildServer(options: FastifyServerOptions = {}): Promise<FastifyInstance> {
  const app = Fastify(options);

  await app.register(healthRoutes, { prefix: '/api' });
  await app.register(fsRoutes, { prefix: '/api' });
  await app.register(telnetRoutes, { prefix: '/api' });
  await app.register(chatRoutes, { prefix: '/api' });

  return app;
}
