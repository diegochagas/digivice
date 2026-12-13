import { describe, expect, it } from 'vitest'
import { parseConfig } from '@/lib/config'

const valid = { AI_SERVER_URL: 'http://my-server:8081/', CHAT_MODEL: 'chat', EMBED_MODEL: 'embed', DATA_DIR: './data' }

describe('configuration', () => {
  it('accepts a valid env and normalises the base URL', () => {
    expect(parseConfig(valid).AI_SERVER_URL).toBe('http://my-server:8081')
    expect(parseConfig({ ...valid, AI_SERVER_URL: 'http://my-server:8081/v1' }).AI_SERVER_URL).toBe('http://my-server:8081')
  })

  it('names the bad value', () => {
    expect(() => parseConfig({ ...valid, AI_SERVER_URL: 'not a url' })).toThrow(/AI_SERVER_URL.*"not a url"/)
  })

  it('points an Ollama-era .env at AI_SERVER_URL', () => {
    const { AI_SERVER_URL: _, ...rest } = valid
    expect(() => parseConfig({ ...rest, OLLAMA_URL: 'http://localhost:11434' })).toThrow(/OLLAMA_URL is no longer used/)
  })
})
