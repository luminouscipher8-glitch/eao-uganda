export function normalizeOrigins(origins: readonly string[]): Set<string> {
  return new Set(
    origins
      .map((origin) => origin.trim().replace(/\/$/, ''))
      .filter((origin) => origin.length > 0)
  );
}

export function isOriginAllowed(origin: string | undefined, allowedOrigins: Set<string>): boolean {
  if (!origin) return true;

  const normalizedOrigin = origin.trim().replace(/\/$/, '');
  return allowedOrigins.has(normalizedOrigin);
}
