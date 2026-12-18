import { describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';
import { normalizeProgramIsActive } from './programActive.js';

describe('program is_active normalization', () => {
  function run(body: Record<string, unknown>) {
    const req = { body } as Request;
    const json = vi.fn();
    const status = vi.fn().mockReturnValue({ json });
    const next = vi.fn();
    normalizeProgramIsActive(req, { status } as unknown as Response, next);
    return { body, status, json, next };
  }
  for (const [input, expected] of [[true, true], [false, false], ['true', true], ['false', false]] as const) {
    it(`normalizes ${JSON.stringify(input)}`, () => {
      const result = run({ is_active: input });
      expect(result.body.is_active).toBe(expected);
      expect(result.next).toHaveBeenCalledOnce();
      expect(result.status).not.toHaveBeenCalled();
    });
  }
  for (const input of [null, 0, 1, '', 'False', 'yes', [], {}]) {
    it(`rejects ${JSON.stringify(input)}`, () => {
      const result = run({ is_active: input });
      expect(result.status).toHaveBeenCalledWith(400);
      expect(result.json).toHaveBeenCalledWith(expect.objectContaining({ success: false, error: 'Invalid program data' }));
      expect(result.next).not.toHaveBeenCalled();
    });
  }
  it('does not alter an omitted field', () => {
    const result = run({ title: 'Updated' });
    expect(result.body).toEqual({ title: 'Updated' });
    expect(result.next).toHaveBeenCalledOnce();
  });
});
