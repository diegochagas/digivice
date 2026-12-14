import { z } from 'zod'

const schema = z.object({
  /** Base URL of the AI server's OpenAI-compatible API, without /v1 (e.g. http://my-server:8081). */
  AI_SERVER_URL: z.url().transform(v => v.replace(/\/+$/, '').replace(/\/v1$/, '')),
  CHAT_MODEL: z.string().min(1),
  EMBED_MODEL: z.string().min(1),
  SEARXNG_URL: z.url().or(z.literal('')).optional().transform(v => v || null),
  DATA_DIR: z.string().min(1),
})

export type Config = z.infer<typeof schema>

type EnvVars = Record<string, string | undefined>

let cached: Config | null = null

/** Point an old Ollama-era .env at the new variable instead of a bare "expected string, received undefined". */
function legacyHint(env: EnvVars): string {
  if (env.AI_SERVER_URL || !env.OLLAMA_URL) return ''
  return ' (OLLAMA_URL is no longer used: set AI_SERVER_URL to the AI server base URL, e.g. http://my-server:8081)'
}

/** Validate an environment. Throws a readable error listing every bad value. Example: parseConfig(process.env). */
export function parseConfig(env: EnvVars): Config {
  const parsed = schema.safeParse(env)
  if (parsed.success) return parsed.data
  const problems = parsed.error.issues
    .map(i => `${i.path.join('.')}: ${i.message} (got ${JSON.stringify(env[String(i.path[0])] ?? null)})`)
    .join('; ')
  throw new Error(`Invalid configuration (copy .env.example to .env and fill it): ${problems}${legacyHint(env)}`)
}

/** Validated environment, cached after the first call. */
export function getConfig(): Config {
  if (!cached) cached = parseConfig(process.env)
  return cached
}
