import type { createSseParser } from './sse'

type SseParser = ReturnType<typeof createSseParser>

export class SseIdleTimeoutError extends Error {
  constructor() {
    super('SSE stream idle timeout')
    this.name = 'SseIdleTimeoutError'
  }
}

/**
 * Reads an SSE body to the end. A connection that stays open without sending a byte for
 * idleTimeoutMs is cancelled and rejected, so a half-open stream can never wait forever.
 */
export async function readSseStream(
  body: ReadableStream<Uint8Array>,
  parser: SseParser,
  idleTimeoutMs: number,
): Promise<void> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  try {
    while (true) {
      let timer: ReturnType<typeof setTimeout> | undefined
      const idle = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new SseIdleTimeoutError()), idleTimeoutMs)
      })
      let result: ReadableStreamReadResult<Uint8Array>
      try {
        result = await Promise.race([reader.read(), idle])
      } finally {
        clearTimeout(timer)
      }
      if (result.done) break
      parser.push(decoder.decode(result.value, { stream: true }))
    }
  } catch (error) {
    if (error instanceof SseIdleTimeoutError) await reader.cancel().catch(() => {})
    throw error
  }
  parser.push(decoder.decode())
  parser.finish()
}
