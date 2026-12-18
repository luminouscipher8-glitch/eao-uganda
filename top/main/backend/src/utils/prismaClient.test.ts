import express from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';

const originalGlobalPrisma = globalThis.prisma;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  globalThis.prisma = originalGlobalPrisma;
  vi.resetModules();
});

describe('shared Prisma client', () => {
  for (const environment of ['development', 'production'] as const) {
    it(`shares the client with database helpers and events in ${environment}`, async () => {
      vi.resetModules();
      vi.stubEnv('NODE_ENV', environment);
      vi.stubEnv('DATABASE_URL', 'postgresql://local_test@127.0.0.1:1/local_test');
      globalThis.prisma = undefined;

      const { prisma } = await import('./prismaClient.js');
      const database = await import('./database.js');
      const { eventsRoutes } = await import('../routes/events.js');
      expect(database.prisma).toBe(prisma);
      expect(database.db.prisma).toBe(prisma);

      const findEvents = vi.spyOn(prisma.event, 'findMany').mockResolvedValue([]);
      const app = express();
      app.use('/events', eventsRoutes);
      const server = app.listen(0, '127.0.0.1');
      try {
        await new Promise<void>((resolve, reject) => {
          server.once('listening', resolve);
          server.once('error', reject);
        });
        const address = server.address();
        if (!address || typeof address === 'string') throw new Error('No local server address');
        const response = await fetch(`http://127.0.0.1:${address.port}/events`);
        expect(response.status).toBe(200);
        expect((await response.json()).data).toEqual([]);
        expect(findEvents).toHaveBeenCalledOnce();
      } finally {
        await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
        await prisma.$disconnect();
      }
    });
  }

  it('reuses the development client after a module reload', async () => {
    vi.resetModules();
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('DATABASE_URL', 'postgresql://local_test@127.0.0.1:1/local_test');
    globalThis.prisma = undefined;
    const first = (await import('./prismaClient.js')).prisma;
    vi.resetModules();
    const second = (await import('./prismaClient.js')).prisma;
    expect(second).toBe(first);
    await first.$disconnect();
  });
});
