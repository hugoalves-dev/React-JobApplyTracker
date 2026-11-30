import assert from 'node:assert/strict'
import test from 'node:test'
import { createSseParser } from './sse.ts'
import { readSseStream, SseIdleTimeoutError } from './sseStream.ts'

const encoder = new TextEncoder()

test('reads every event until the server closes the stream', async () => {
  const events = []
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode('event: token\ndata: {"content":"Hi"}\n\n'))
      controller.enqueue(encoder.encode('event: complete\ndata: {"sources":[]}\n\n'))
      controller.close()
    },
  })

  await readSseStream(body, createSseParser((event, data) => events.push({ event, data })), 1_000)

  assert.deepEqual(events.map((e) => e.event), ['token', 'complete'])
})

test('rejects and cancels a stream that goes silent without closing', async () => {
  let cancelled = false
  const events = []
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode('event: token\ndata: {"content":"partial"}\n\n'))
    },
    cancel() { cancelled = true },
  })

  await assert.rejects(
    readSseStream(body, createSseParser((event) => events.push(event)), 50),
    SseIdleTimeoutError,
  )
  assert.equal(cancelled, true)
  assert.deepEqual(events, ['token'])
})
