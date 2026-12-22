import { SITE, type HealthResponse } from '@fuku/shared';
import type { FastifyPluginAsync } from 'fastify';

export const healthRoutes: FastifyPluginAsync = async (app) => {
  app.get('/health', async (): Promise<HealthResponse> => ({
    status: 'ok',
    service: 'fuku-api',
    version: SITE.version,
    uptimeSeconds: Math.round(process.uptime()),
  }));
};
