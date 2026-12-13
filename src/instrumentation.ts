/**
 * Next.js startup hook: validate .env when the server boots, so a missing or bad
 * AI_SERVER_URL fails at start with a clear message instead of on the first chat.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const { getConfig } = await import('./lib/config')
  getConfig()
}
