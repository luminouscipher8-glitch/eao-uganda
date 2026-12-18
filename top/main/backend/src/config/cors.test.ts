import { describe, expect, it } from 'vitest';
import { isOriginAllowed, normalizeOrigins } from './cors.js';

describe('CORS origin allowlist', () => {
  it('normalizes whitespace and trailing slashes', () => {
    const origins = normalizeOrigins([
      ' https://example.com/ ',
      'http://localhost:5173/',
      '',
    ]);

    expect(origins).toEqual(new Set([
      'https://example.com',
      'http://localhost:5173',
    ]));
  });

  it('allows configured browser origins', () => {
    const origins = normalizeOrigins(['https://example.com']);

    expect(isOriginAllowed('https://example.com/', origins)).toBe(true);
  });

  it('allows requests without an Origin header', () => {
    const origins = normalizeOrigins(['https://example.com']);

    expect(isOriginAllowed(undefined, origins)).toBe(true);
  });

  it('rejects unconfigured browser origins', () => {
    const origins = normalizeOrigins(['https://example.com']);

    expect(isOriginAllowed('https://attacker.example', origins)).toBe(false);
  });
});
