# Android app (Capacitor)

The Android app is the same React bundle packaged with [Capacitor 8](https://capacitorjs.com/docs/android).
There is no second frontend: `android/` is a thin native shell, and the web assets are copied into
the APK at build time (`webDir: dist`). Production never loads the UI from a remote server
(`server.url` is not set).

## Prerequisites

| Tool | Version |
| --- | --- |
| Node.js | 22+ (Capacitor 8 CLI requirement) |
| JDK | 21 (Android Studio's bundled JBR works) |
| Android Studio | Narwhal (2025.1) or newer |
| Android SDK | Platform 36 + Build-Tools (Android Studio installs them on first sync) |
| Gradle | Wrapper-managed (8.14.x), no global install needed |

See the official [environment setup](https://capacitorjs.com/docs/getting-started/environment-setup).

## Daily workflow

```bash
npm ci
npm run android:sync   # tsc + vite build --mode android, then cap sync android
npm run android:open   # open android/ in Android Studio
npm run android:run    # build, sync and run on a connected device/emulator
npm run android:apk    # build + sync + ./gradlew assembleDebug
```

The debug APK ends up in `android/app/build/outputs/apk/debug/app-debug.apk`.

`vite build --mode android` loads `.env.android` (production API) and skips the PWA service
worker: the assets already live inside the APK, so a worker would only add a stale cache layer.

## How the WebView talks to the API

- `server.hostname` is `applywell.hugojava.dev` with the `https` scheme, so the app's origin is
  `https://applywell.hugojava.dev`, the same origin as the web deploy. Against
  `jobapply-api.hugojava.dev` it stays **same-site**, which means:
  - the existing CORS allow-list already covers it (no backend change);
  - the `HttpOnly; Secure; SameSite=Lax` refresh cookie is sent on `/auth/refresh`, so token
    refresh, logout and session persistence behave exactly as on the web.
- The request goes over the network to the real API host; only `applywell.hugojava.dev` itself
  is answered locally from the APK.
- `CapacitorHttp` stays disabled: requests keep the WebView's CORS/cookie rules, and the SSE
  stream used by the assistant keeps working.
- A refresh that fails for lack of network no longer clears the session. Only a definitive
  `400/401/403` from `/auth/refresh` does.
- App data (including the stored access token) is excluded from Android backup and device
  transfer.

## Native behaviour

| Area | Behaviour |
| --- | --- |
| Back button | Closes the open dialog/assistant/mobile menu first, then navigates back; exits on Dashboard/Login |
| Start route | Signed-out users land on Login instead of the marketing page |
| System bars | Edge-to-edge handled by Capacitor `SystemBars`; icon colour follows the app theme |
| Splash / icon | Generated from `assets/` (see below); hidden once React mounts |
| External links | Open in the system browser (Capacitor default for other hosts) |
| Google Drive / Gmail OAuth | Opened in the system browser (Custom Tabs), never inside the WebView. After consenting, return to the app; the status refreshes on resume |
| Exports (CSV/XLSX) | Written to the app cache and offered through the Android share sheet (no storage permission) |
| Offline | Existing offline banner and read cache; no new offline sync in this MVP |
| Passkeys | Hidden on Android for now (see limitations) |

## Icons and splash

Sources live in `assets/` (generated from the brand mark). To regenerate after changing them:

```bash
npx @capacitor/assets@3.0.5 generate --android \
  --iconBackgroundColor '#111111' --iconBackgroundColorDark '#111111' \
  --splashBackgroundColor '#f9f9f8' --splashBackgroundColorDark '#111111'
```

## CI

The `Android` job in `.github/workflows/frontend.yml` runs in parallel with the web jobs and never
gates the web deploy.

- Every PR/push: debug APK uploaded as the `applywell-debug-apk` artifact.
- Push to `main`/`master` or manual dispatch, **when signing secrets exist**: signed release AAB
  uploaded as `applywell-release-aab` (`versionCode` = run number, `versionName` = `1.0.<run>`).
- Same events, **when `PLAY_SERVICE_ACCOUNT_JSON` also exists**: the AAB goes to the Google Play
  internal testing track of `dev.hugojava.applywell` (testers list only, not public). Play only
  accepts API uploads after the first AAB was uploaded by hand in Play Console.

Required repository secrets for the AAB:

| Secret | Content |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | `base64 -w0 release.jks` |
| `ANDROID_KEYSTORE_PASSWORD` | keystore password |
| `ANDROID_KEY_ALIAS` | key alias |
| `ANDROID_KEY_PASSWORD` | key password |
| `PLAY_SERVICE_ACCOUNT_JSON` | optional: JSON key of a service account with release access to the app in Play Console |

Keystores are git-ignored. For a local release build export the same variables plus
`ANDROID_KEYSTORE_PATH` and run `./gradlew bundleRelease` in `android/`.

## Before publishing

- **Application ID**: `dev.hugojava.applywell`, registered in Play Console. It can never change.
- Play App Signing is on: Google holds the app signing key and the keystore above is only the
  upload key.

## Known limitations / follow-ups

- **Passkeys**: the Android WebView only supports WebAuthn when enabled through
  `androidx.webkit` (`WebSettingsCompat.setWebAuthenticationSupport`), plus a Digital Asset Links
  file (`/.well-known/assetlinks.json`) tying the app's signing certificate to
  `applywell.hugojava.dev`, and probably accepting the app origin on the backend. Needs the final
  signing key, so it is left for a follow-up issue.
- **OAuth return to the app**: the provider callback currently finishes in the browser on the web
  app. Android App Links for `applywell.hugojava.dev` (also via `assetlinks.json`) would bring the
  user straight back into the app.
- iOS, Play production release, push notifications, Share Target and offline sync are out of scope.
