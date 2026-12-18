import { afterEach, describe, expect, it, vi } from 'vitest';
import { validateEnvironmentProfile } from './environment.js';

afterEach(() => vi.unstubAllEnvs());

function configurePayments() {
  for (const [key, value] of Object.entries({
    SUPABASE_URL: 'https://supabase.example.invalid',
    SUPABASE_ANON_KEY: 'test', SUPABASE_SERVICE_ROLE_KEY: 'test',
    DATABASE_URL: 'postgresql://test@127.0.0.1:1/test',
    FRONTEND_URL: 'https://frontend.example.invalid',
    BACKEND_URL: 'https://backend.example.invalid',
    PESAPAL_CONSUMER_KEY: 'test', PESAPAL_CONSUMER_SECRET: 'test',
    PESAPAL_NOTIFICATION_ID: 'test-ipn-id', ENABLE_PESAPAL: 'true',
    ENABLE_EMAIL: 'false', ENABLE_UPLOADS: 'false', ENABLE_VERIFICATION_ROUTES: 'false',
    PESAPAL_WEBHOOK_SECRET: '',
  })) vi.stubEnv(key, value);
}

describe('Pesapal environment validation', () => {
  it('accepts production configuration without an unsupported webhook secret', () => {
    configurePayments();
    expect(validateEnvironmentProfile('production').paymentsEnabled).toBe(true);
  });
  it.each(['PESAPAL_CONSUMER_KEY', 'PESAPAL_CONSUMER_SECRET', 'PESAPAL_NOTIFICATION_ID', 'BACKEND_URL'])(
    'still requires %s when payments are enabled', (key) => {
      configurePayments();
      vi.stubEnv(key, '');
      expect(() => validateEnvironmentProfile('production')).toThrow(key);
    },
  );
  it('does not require Pesapal settings when payments are disabled', () => {
    configurePayments();
    for (const key of ['PESAPAL_CONSUMER_KEY', 'PESAPAL_CONSUMER_SECRET', 'PESAPAL_NOTIFICATION_ID', 'BACKEND_URL']) vi.stubEnv(key, '');
    vi.stubEnv('ENABLE_PESAPAL', 'false');
    expect(validateEnvironmentProfile('production').paymentsEnabled).toBe(false);
  });
});
