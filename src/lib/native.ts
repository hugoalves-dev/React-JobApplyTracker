import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'
import { Browser } from '@capacitor/browser'
import type { Theme } from './theme'

export const isNativeApp = (): boolean => Capacitor.isNativePlatform()

export function syncSystemBars(theme: Theme): void {
  if (!isNativeApp()) return
  SystemBars.setStyle({
    style: theme === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light,
  }).catch(() => {})
}

/**
 * Sends the user to a third-party authorization page. On Android this opens the
 * system browser (Custom Tabs) instead of navigating the WebView, per RFC 8252:
 * the provider's login never runs inside the app's WebView.
 *
 * Returns true when the current page is being replaced (web), false when the app
 * stays on screen and the caller should reset its busy state (native).
 */
export async function openAuthorizationUrl(url: string): Promise<boolean> {
  if (!isNativeApp()) {
    window.location.href = url
    return true
  }
  await Browser.open({ url })
  return false
}

export const APP_RESUME_EVENT = 'applywell:resume'
