import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Server } from 'node:http';
import type { PrismaClient } from '@prisma/client';

// Never run against a remote or ordinary development database.
const url = process.env.TEST_DATABASE_URL || '';
let safe = false;
try {
  const parsed = new URL(url);
  safe = process.env.NODE_ENV === 'test' && parsed.hostname === '127.0.0.1' && parsed.port === '55439' &&
    parsed.pathname === '/eao_checkout' && process.env.DATABASE_URL === url;
} catch { /* isolated database not configured */ }

describe.runIf(safe)('admin program active updates on local PostgreSQL', () => {
  let prisma: PrismaClient;
  let server: Server;
  let base: string;
  let authSpy: ReturnType<typeof vi.spyOn>;
  let dataApiSpy: ReturnType<typeof vi.spyOn>;
  beforeAll(async () => {
    ({ prisma } = await import('../utils/prismaClient.js'));
    const { SupabaseAuth } = await import('./supabaseAuth.js');
    authSpy = vi.spyOn(SupabaseAuth, 'verifySupabaseToken').mockImplementation(async (token: string) => ({
      userId: 'test-user', email: 'test@example.invalid', role: token.includes('nonadmin') ? 'authenticated' : 'admin', aud: 'authenticated', exp: 0, iat: 0,
    }));
    // HEAD uses Supabase for programs; the current development tree uses Prisma.
    // Substitute only the old Data API adapter with the same disposable database.
    const { supabase } = await import('../lib/supabase.js');
    dataApiSpy = vi.spyOn(supabase, 'from').mockImplementation(((table: string) => {
      if (table !== 'programs') throw new Error('Unexpected external database request');
      return { update: (values: Record<string, unknown>) => ({ eq: (_key: string, id: string) => ({ select: () => ({
        single: async () => {
          const { updated_at: _timestamp, ...data } = values;
          try { return { data: await prisma.program.update({ where: { id }, data: data as any }), error: null }; }
          catch (error) { return { data: null, error }; }
        },
      }) }) }) };
    }) as any);
    const app = (await import('../index.js')).default;
    server = await new Promise<Server>((resolve, reject) => {
      const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
      instance.once('error', reject);
    });
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  }, 20000);
  afterAll(async () => {
    authSpy?.mockRestore(); dataApiSpy?.mockRestore();
    if (server) await new Promise<void>(resolve => server.close(() => resolve()));
    if (prisma) await prisma.$disconnect();
  });
  async function makeProgram(is_active: boolean) {
    return prisma.program.create({ data: { title: 'Integration program', description: 'Test', impact: 'Test', category: 'education',
      type: 'EDUCATION', start_date: new Date('2026-01-01T00:00:00Z'), is_active, goals: [] } });
  }
  async function update(id: string, body: unknown, token: string | null = 'test-admin') {
    return fetch(`${base}/api/admin/programs/${id}`, { method: 'PUT',
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
  }
  for (const [input, expected] of [[true, true], [false, false], ['true', true], ['false', false]] as const) {
    it(`normalizes ${JSON.stringify(input)} to ${expected}`, async () => {
      const program = await makeProgram(!expected);
      const result = await update(program.id, { is_active: input });
      expect(result.status).toBe(200);
      expect((await prisma.program.findUniqueOrThrow({ where: { id: program.id } })).is_active).toBe(expected);
      expect((await result.json()).data.is_active).toBe(expected);
    });
  }
  for (const invalid of [null, 0, 1, '', 'False', 'yes', [], {}]) {
    it(`rejects ${JSON.stringify(invalid)} without applying other fields`, async () => {
      const program = await makeProgram(true);
      const result = await update(program.id, { is_active: invalid, title: 'Must not persist' });
      expect(result.status).toBe(400);
      expect(await result.json()).toMatchObject({ success: false, error: 'Invalid program data' });
      const saved = await prisma.program.findUniqueOrThrow({ where: { id: program.id } });
      expect(saved.is_active).toBe(true);
      expect(saved.title).toBe(program.title);
    });
  }
  for (const state of [true, false]) it(`leaves omitted is_active ${state}`, async () => {
    const program = await makeProgram(state);
    const result = await update(program.id, { title: 'Updated title' });
    expect(result.status).toBe(200);
    const saved = await prisma.program.findUniqueOrThrow({ where: { id: program.id } });
    expect(saved.is_active).toBe(state); expect(saved.title).toBe('Updated title');
  });
  it('preserves authentication and admin authorization', async () => {
    const program = await makeProgram(true);
    expect((await update(program.id, { is_active: false }, null)).status).toBe(401);
    expect((await update(program.id, { is_active: false }, 'test-nonadmin')).status).toBe(403);
    expect((await prisma.program.findUniqueOrThrow({ where: { id: program.id } })).is_active).toBe(true);
  });
});
