import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { App as CapApp } from '@capacitor/app'
import { SplashScreen } from '@capacitor/splash-screen'
import { APP_RESUME_EVENT, isNativeApp } from '@/lib/native'

const EXIT_ROUTES = new Set(['/', '/dashboard', '/login'])

/** Wires Android-only behaviour (hardware back, resume, splash). Renders nothing. */
export function NativeShell() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const pathRef = useRef(pathname)
  pathRef.current = pathname

  useEffect(() => {
    if (!isNativeApp()) return
    SplashScreen.hide().catch(() => {})

    const back = CapApp.addListener('backButton', ({ canGoBack }) => {
      // Dialogs, the assistant and the mobile menu all close on Escape.
      if (document.querySelector('[role="dialog"], [data-overlay-open]')) {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
        return
      }
      if (EXIT_ROUTES.has(pathRef.current) || !canGoBack) {
        CapApp.exitApp()
        return
      }
      navigate(-1)
    })
    const resume = CapApp.addListener('resume', () => {
      window.dispatchEvent(new Event(APP_RESUME_EVENT))
    })

    return () => {
      back.then((h) => h.remove())
      resume.then((h) => h.remove())
    }
  }, [navigate])

  return null
}
