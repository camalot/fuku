import { createDefaultTree, Vfs, type FsTreeResponse, type MotdResponse } from '@fuku/shared';
import type { FastifyPluginAsync } from 'fastify';

export const fsRoutes: FastifyPluginAsync = async (app) => {
  const vfs = new Vfs(createDefaultTree());

  /** The filesystem image the app mounts at boot. */
  app.get('/fs/tree', async (): Promise<FsTreeResponse> => ({ root: vfs.snapshot() }));

  app.get('/motd', async (): Promise<MotdResponse> => ({ motd: vfs.readFile('/etc/motd') }));
};
