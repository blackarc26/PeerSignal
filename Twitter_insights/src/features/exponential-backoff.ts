/**
 * Returns how long (ms) to wait before retrying after a rate-limit response,
 * growing with each consecutive hit and capped at 15 minutes.
 */
export function calculateForRateLimit(rateLimitCount: number): number {
  const base = 60 * 1000; // 1 minute
  const wait = base * Math.pow(2, Math.max(0, rateLimitCount));
  return Math.min(wait, 15 * 60 * 1000);
}
