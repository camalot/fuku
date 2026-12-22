import type { ChatRoomsResponse } from '@fuku/shared';
import type { FastifyPluginAsync } from 'fastify';

/**
 * STUB. Only the room list exists. The WebSocket endpoint, message fan-out and
 * presence are described in docs/deferred/chat.md.
 */
export const chatRoutes: FastifyPluginAsync = async (app) => {
  app.get('/chat/rooms', async (): Promise<ChatRoomsResponse> => ({
    rooms: [{ id: 'lobby', name: '#lobby', topic: 'Say hello (stub)', users: 0 }],
  }));
};
