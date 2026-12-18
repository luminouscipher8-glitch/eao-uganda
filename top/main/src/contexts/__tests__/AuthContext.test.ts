import { describe, expect, it } from 'vitest';
import { getEffectiveRole } from '../AuthContext.js';

describe('AuthContext role trust model', () => {
  it('accepts an admin role from app metadata', () => {
    expect(
      getEffectiveRole({
        app_metadata: { role: 'admin' },
      })
    ).toBe('admin');
  });

  it('accepts authenticated only from app metadata', () => {
    expect(
      getEffectiveRole({
        app_metadata: { role: 'authenticated' },
      })
    ).toBe('authenticated');
  });

  it('ignores a role set only in user metadata', () => {
    expect(
      getEffectiveRole({
        user_metadata: { role: 'admin' },
      })
    ).toBeNull();
  });

  it('ignores a top-level role fallback', () => {
    expect(
      getEffectiveRole({
        role: 'admin',
      })
    ).toBeNull();
  });

  it('does not use app_metadata authenticated as admin authorization', () => {
    expect(
      getEffectiveRole({
        app_metadata: { role: 'authenticated' },
      }) === 'admin'
    ).toBe(false);
  });
});
