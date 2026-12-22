import {
  isAllowedRemote,
  REMOTE_HOSTS,
  type ApiErrorBody,
  type TelnetConnectRequest,
  type TelnetHostsResponse,
} from '@fuku/shared';
import type { FastifyPluginAsync } from 'fastify';

export const telnetRoutes: FastifyPluginAsync = async (app) => {
  app.get('/telnet/hosts', async (): Promise<TelnetHostsResponse> => ({
    hosts: [...REMOTE_HOSTS],
  }));

  /**
   * STUB. Will open a TCP connection to an allowlisted host and hand back a
   * WebSocket to relay bytes. See docs/deferred/telnet-bridge.md.
   */
  app.post<{ Body: TelnetConnectRequest; Reply: ApiErrorBody }>(
    '/telnet/sessions',
    {
      schema: {
        body: {
          type: 'object',
          required: ['host', 'port'],
          additionalProperties: false,
          properties: {
            host: { type: 'string', minLength: 1, maxLength: 253 },
            port: { type: 'integer', minimum: 1, maximum: 65535 },
          },
        },
      },
    },
    async (request, reply) => {
      const { host, port } = request.body;
      if (!isAllowedRemote(host, port)) {
        return reply.code(403).send({
          error: 'host_not_allowed',
          message: `${host}:${port} is not on the allowlist`,
        });
      }
      return reply.code(501).send({
        error: 'not_implemented',
        message: 'The telnet bridge is not implemented yet',
        doc: 'docs/deferred/telnet-bridge.md',
      });
    },
  );
};
