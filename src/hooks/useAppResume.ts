import { useEffect, useRef } from 'react'
import { APP_RESUME_EVENT } from '@/lib/native'

/** Runs `callback` when the Android app returns to the foreground. No-op on the web. */
export function useAppResume(callback: () => void): void {
  const ref = useRef(callback)
  ref.current = callback

  useEffect(() => {
    const handler = () => ref.current()
    window.addEventListener(APP_RESUME_EVENT, handler)
    return () => window.removeEventListener(APP_RESUME_EVENT, handler)
  }, [])
}
