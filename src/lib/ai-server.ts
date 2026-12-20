/**
 * Thin wrapper around the home AI server's OpenAI-compatible API (llama-swap):
 * chat via /v1/chat/completions, embeddings via /v1/embeddings.
 * Replaced the laptop Ollama wrapper (src/lib/ollama.ts) in the ai-server-llm branch.
 */
import { z } from 'zod'
import { getConfig } from './config'

export interface LlmMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface ChatOptions {
  /** Ask for a JSON OBJECT reply. Never use it for a JSON list: Qwen4 then squashes the list. */
  json?: boolean
  temperature?: number
}

export interface AiServerTarget {
  baseUrl: string
  chatModel: string
  embedModel: string
  fetchFn: typeof fetch
}

const CHAT_TIMEOUT_MS = 180_000
const EMBED_TIMEOUT_MS = 60_000

/** Qwen3-Embedding works best with an instruction on queries only (documents are embedded as-is). */
export const QUERY_INSTRUCTION = 'Instruct: Given a question, retrieve passages that answer it\nQuery: '

const chatReplySchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string().nullable() }) })).min(1),
})
const embedReplySchema = z.object({
  data: z.array(z.object({ index: z.number().optional(), embedding: z.array(z.number()) })),
})

/** Strip any leaked <think>...</think> block from reasoning models. */
export function stripThink(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/g, '').trim()
}

/** Wrap a lore question in the Qwen3-Embedding query instruction. Example: embedQuery('Who is Agumon?'). */
export function embedQuery(question: string): string {
  return `${QUERY_INSTRUCTION}${question}`
}

/** Request body for /v1/chat/completions. Example: chatRequestBody('muse-glimmer-1.5-30b-low', msgs, { json: true }). */
export function chatRequestBody(model: string, messages: LlmMessage[], opts: ChatOptions = {}): Record<string, unknown> {
  return {
    model,
    messages,
    stream: false,
    temperature: opts.temperature ?? 0.7,
    chat_template_kwargs: { enable_thinking: false },
    ...(opts.json ? { response_format: { type: 'json_object' } } : {}),
  }
}

/** Extract the answer text from a chat completion reply, with the bad shape in the error. */
export function parseChatReply(reply: unknown): string {
  const parsed = chatReplySchema.safeParse(reply)
  if (!parsed.success) {
    throw new Error(`AI server chat reply has no choices[0].message.content: ${JSON.stringify(reply).slice(0, 300)}`)
  }
  return stripThink(parsed.data.choices[0].message.content ?? '')
}

/** Extract vectors in input order from an embeddings reply; checks one vector per input. */
export function parseEmbedReply(reply: unknown, expected: number): number[][] {
  const parsed = embedReplySchema.safeParse(reply)
  if (!parsed.success || parsed.data.data.length !== expected) {
    throw new Error(`AI server embeddings reply should hold ${expected} data[i].embedding rows, got: ${JSON.stringify(reply).slice(0, 300)}`)
  }
  const rows = [...parsed.data.data].sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
  return rows.map(r => r.embedding)
}

async function postJson(target: AiServerTarget, route: string, body: unknown, timeoutMs: number): Promise<unknown> {
  const send = () => target.fetchFn(`${target.baseUrl}${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  })
  // One retry on a connection error (fetch throws TypeError; AGENTS.md defensive category).
  // Timeouts and HTTP errors are not retried.
  const res = await send().catch((err: unknown) => (err instanceof TypeError ? send() : Promise.reject(err)))
  if (!res.ok) throw new Error(`AI server ${route} failed: ${res.status} ${(await res.text()).slice(0, 300)}`)
  return res.json()
}

/** One non-streaming chat completion; returns the reply text. */
export async function chatWith(target: AiServerTarget, messages: LlmMessage[], opts: ChatOptions = {}): Promise<string> {
  const reply = await postJson(target, '/v1/chat/completions', chatRequestBody(target.chatModel, messages, opts), CHAT_TIMEOUT_MS)
  return parseChatReply(reply)
}

/** Embed a batch of texts; one vector per input, same order. */
export async function embedWith(target: AiServerTarget, inputs: string[]): Promise<number[][]> {
  const reply = await postJson(target, '/v1/embeddings', { model: target.embedModel, input: inputs }, EMBED_TIMEOUT_MS)
  return parseEmbedReply(reply, inputs.length)
}

/** True when the server answers /v1/models within 2 s. */
export async function reachableWith(target: AiServerTarget): Promise<boolean> {
  try {
    const res = await target.fetchFn(`${target.baseUrl}/v1/models`, { signal: AbortSignal.timeout(2000) })
    return res.ok
  } catch {
    return false
  }
}

function configuredTarget(): AiServerTarget {
  const cfg = getConfig()
  return { baseUrl: cfg.AI_SERVER_URL, chatModel: cfg.CHAT_MODEL, embedModel: cfg.EMBED_MODEL, fetchFn: fetch }
}

export const chat = (messages: LlmMessage[], opts: ChatOptions = {}) => chatWith(configuredTarget(), messages, opts)
export const embed = (inputs: string[]) => embedWith(configuredTarget(), inputs)
export const aiServerReachable = () => reachableWith(configuredTarget())
