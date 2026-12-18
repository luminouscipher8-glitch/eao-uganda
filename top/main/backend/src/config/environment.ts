export type EnvironmentProfile = 'development' | 'test' | 'production';

export interface EnvironmentValidationIssue {
  variable: string;
  reason: string;
}

function value(name: string): string | undefined {
  const configured = process.env[name]?.trim();
  return configured ? configured : undefined;
}

function requireVariables(names: string[], issues: EnvironmentValidationIssue[]): void {
  for (const name of names) {
    if (!value(name)) {
      issues.push({ variable: name, reason: 'required for this environment profile' });
    }
  }
}

function isValidHttpUrl(name: string, issues: EnvironmentValidationIssue[]): void {
  const configured = value(name);
  if (!configured) return;

  try {
    const url = new URL(configured);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('invalid protocol');
  } catch {
    issues.push({ variable: name, reason: 'must be an absolute HTTP(S) URL' });
  }
}

export function getEnvironmentProfile(): EnvironmentProfile {
  const configured = value('NODE_ENV')?.toLowerCase();
  if (configured === 'production') return 'production';
  if (configured === 'test') return 'test';
  return 'development';
}

export function validateEnvironmentProfile(profile: EnvironmentProfile = getEnvironmentProfile()) {
  const issues: EnvironmentValidationIssue[] = [];

  // Core infrastructure is always needed for runtime, including development.
  if (profile !== 'test') {
    requireVariables([
      'SUPABASE_URL',
      'SUPABASE_ANON_KEY',
      'SUPABASE_SERVICE_ROLE_KEY',
      'DATABASE_URL',
      'FRONTEND_URL',
    ], issues);
  }

  isValidHttpUrl('SUPABASE_URL', issues);
  isValidHttpUrl('FRONTEND_URL', issues);
  isValidHttpUrl('BACKEND_URL', issues);

  // Payment processing is enabled by default unless explicitly disabled.
  const paymentsEnabled = value('ENABLE_PESAPAL')?.toLowerCase() !== 'false';
  if (paymentsEnabled && profile !== 'test') {
    requireVariables([
      'PESAPAL_CONSUMER_KEY',
      'PESAPAL_CONSUMER_SECRET',
      'PESAPAL_NOTIFICATION_ID',
      'BACKEND_URL',
    ], issues);
  }

  // Email is optional unless explicitly enabled.
  if (value('ENABLE_EMAIL')?.toLowerCase() === 'true') {
    requireVariables(['RESEND_API_KEY', 'FROM_EMAIL'], issues);
  }

  // Uploads use the Supabase service integration and should fail clearly if enabled.
  if (value('ENABLE_UPLOADS')?.toLowerCase() === 'true') {
    requireVariables(['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'], issues);
  }

  if (value('ENABLE_VERIFICATION_ROUTES')?.toLowerCase() === 'true') {
    requireVariables(['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'], issues);
  }

  if (issues.length > 0) {
    const details = issues
      .map((issue) => `${issue.variable}: ${issue.reason}`)
      .join('; ');
    throw new Error(`Environment validation failed (${profile}) — ${details}`);
  }

  return {
    profile,
    paymentsEnabled,
    emailEnabled: value('ENABLE_EMAIL')?.toLowerCase() === 'true',
    uploadsEnabled: value('ENABLE_UPLOADS')?.toLowerCase() === 'true',
    verificationRoutesEnabled: value('ENABLE_VERIFICATION_ROUTES')?.toLowerCase() === 'true',
  };
}
