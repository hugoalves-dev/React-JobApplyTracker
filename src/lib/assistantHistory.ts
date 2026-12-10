import { type AssistantErrorCode, type AssistantSource } from '@/api/assistant'
import { createAssistantConversationId, isValidAssistantConversationId } from '@/lib/assistantConversation'
import { decryptData, encryptData, getEncryptionKey } from '@/lib/crypto'
import { getDb } from '@/lib/db'
import { useAuthStore } from '@/store/authStore'

export interface AssistantMessage {
  id: number
  role: 'user' | 'assistant'
  content: string
  sources?: AssistantSource[]
  failed?: boolean
  prompt?: string
  responseId?: number
  errorCode?: AssistantErrorCode
  retryAvailableAt?: number
}

export interface AssistantHistoryState {
  conversationId: string
  messages: AssistantMessage[]
}

function getHistoryKey(): { storageKey: string; encryptionKey: Promise<CryptoKey> } | null {
  const userId = useAuthStore.getState().user?.id
  if (!userId) return null
  return {
    storageKey: `assistant-history:${userId}`,
    encryptionKey: getEncryptionKey(userId),
  }
}

function newHistory(messages: AssistantMessage[] = []): AssistantHistoryState {
  return {
    conversationId: createAssistantConversationId(),
    messages,
  }
}

export async function loadAssistantHistory(): Promise<AssistantHistoryState> {
  const key = getHistoryKey()
  if (!key) return newHistory()

  try {
    const db = await getDb()
    const entry = await db.get('assistantHistory', key.storageKey)
    if (!entry) return newHistory()

    const stored = await decryptData<unknown>(entry.data, await key.encryptionKey)
    if (Array.isArray(stored)) return newHistory(stored as AssistantMessage[])

    if (stored && typeof stored === 'object') {
      const history = stored as AssistantHistoryState
      if (Array.isArray(history.messages)) {
        if (isValidAssistantConversationId(history.conversationId)) return history
        return newHistory(history.messages)
      }
    }
  } catch {
    return newHistory()
  }

  return newHistory()
}

let pendingWrite: Promise<void> = Promise.resolve()

/**
 * Writes run one at a time in call order. Encryption is async, so two overlapping saves
 * could otherwise land out of order, e.g. a cleared conversation overwritten by the
 * last answer that was still being encrypted.
 */
export function saveAssistantHistory(conversationId: string, messages: AssistantMessage[]): Promise<void> {
  const key = getHistoryKey()
  if (!key) return Promise.resolve()

  const write = pendingWrite.then(async () => {
    const db = await getDb()
    await db.put('assistantHistory', {
      key: key.storageKey,
      data: await encryptData({ conversationId, messages }, await key.encryptionKey),
    })
  })
  pendingWrite = write.catch(() => undefined)
  return write
}
