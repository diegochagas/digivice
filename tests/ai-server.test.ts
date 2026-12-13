import { describe, expect, it } from 'vitest'
import {
  chatRequestBody, chatWith, embedQuery, embedWith, parseChatReply, parseEmbedReply, reachableWith,
  type AiServerTarget,
} from '@/lib/ai-server'
import { assertSameDims } from '@/lib/lore'

interface RecordedCall {
  url: string
  body: Record<string, unknown> | null
}

/** Named fake for the AI server: answers each POST with the next canned reply and records the requests. */
function fakeAiServer(replies: Array<{ status: number; json: unknown } | Error>) {
  const calls: RecordedCall[] = []
  const fetchFn = (async (url: string, init?: RequestInit) => {
    calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : null })
    const next = replies.shift()
    if (!next) throw new Error('fakeAiServer: no canned reply left')
    if (next instanceof Error) throw next
    return new Response(JSON.stringify(next.json), { status: next.status })
  }) as typeof fetch
  const target: AiServerTarget = { baseUrl: 'http://fake-server:8081', chatModel: 'chat-model', embedModel: 'embed-model', fetchFn }
  return { target, calls }
}

const chatReply = (content: string) => ({ choices: [{ message: { role: 'assistant', content } }] })

describe('chat request body', () => {
  it('disables thinking and asks for a JSON object only when json is set', () => {
    const body = chatRequestBody('m', [{ role: 'user', content: 'hi' }], { json: true })
    expect(body).toMatchObject({ model: 'm', stream: false, chat_template_kwargs: { enable_thinking: false } })
    expect(body.response_format).toEqual({ type: 'json_object' })
    expect(chatRequestBody('m', []).response_format).toBeUndefined()
  })
})

describe('reply parsing', () => {
  it('reads choices[0].message.content and strips leaked think blocks', () => {
    expect(parseChatReply(chatReply('<think>hmm</think> {"reply":"Hi!"}'))).toBe('{"reply":"Hi!"}')
  })

  it('names the bad shape when the chat reply has no choices', () => {
    expect(() => parseChatReply({ message: { content: 'ollama style' } })).toThrow(/choices\[0\]\.message\.content.*ollama style/)
  })

  it('returns embeddings in input order and rejects a count mismatch', () => {
    const reply = { data: [{ index: 1, embedding: [2] }, { index: 0, embedding: [1] }] }
    expect(parseEmbedReply(reply, 2)).toEqual([[1], [2]])
    expect(() => parseEmbedReply(reply, 3)).toThrow(/3 data\[i\]\.embedding rows/)
  })
})

describe('AI server calls', () => {
  it('posts chat to /v1/chat/completions with the configured model', async () => {
    const { target, calls } = fakeAiServer([{ status: 200, json: chatReply('Hello, tamer!') }])
    await expect(chatWith(target, [{ role: 'user', content: 'hi' }])).resolves.toBe('Hello, tamer!')
    expect(calls[0].url).toBe('http://fake-server:8081/v1/chat/completions')
    expect(calls[0].body).toMatchObject({ model: 'chat-model' })
  })

  it('retries once on a connection error, not on an HTTP error', async () => {
    const flaky = fakeAiServer([new TypeError('fetch failed'), { status: 200, json: chatReply('ok') }])
    await expect(chatWith(flaky.target, [])).resolves.toBe('ok')
    const down = fakeAiServer([{ status: 502, json: { error: 'model file missing' } }])
    await expect(chatWith(down.target, [])).rejects.toThrow(/AI server \/v1\/chat\/completions failed: 502.*model file missing/)
    expect(down.calls).toHaveLength(1)
  })

  it('posts embeddings to /v1/embeddings with the embed model', async () => {
    const { target, calls } = fakeAiServer([{ status: 200, json: { data: [{ index: 0, embedding: [0.1, 0.2] }] } }])
    await expect(embedWith(target, ['Agumon'])).resolves.toEqual([[0.1, 0.2]])
    expect(calls[0]).toEqual({ url: 'http://fake-server:8081/v1/embeddings', body: { model: 'embed-model', input: ['Agumon'] } })
  })

  it('reports the server unreachable instead of throwing', async () => {
    const { target } = fakeAiServer([new TypeError('fetch failed')])
    await expect(reachableWith(target)).resolves.toBe(false)
  })
})

describe('lore query', () => {
  it('prefixes queries with the Qwen3-Embedding instruction', () => {
    expect(embedQuery('Who is Agumon?')).toBe('Instruct: Given a question, retrieve passages that answer it\nQuery: Who is Agumon?')
  })

  it('refuses an index built by another embedding model', () => {
    expect(() => assertSameDims(768, 1024)).toThrow(/768-dim.*1024.*npm run lore:build/)
    expect(() => assertSameDims(1024, 1024)).not.toThrow()
  })
})
