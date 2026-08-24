# Asikko Android App via Trusted Web Activity (TWA) — Build Pathway

> **Status:** Approved plan, not yet executed. Decisions locked: **Bubblewrap CLI** +
> **sideloaded APK** (no Play Store initially). The web app's PWA foundation is
> already shipped (see `docs/asikko-pwa.md`), so this wraps it into a real
> installable Android `.apk` rather than rewriting anything.
>
> **Chosen pathway:** Bubblewrap/TWA over Capacitor or React Native. The PWA
> already covers push (VAPID), offline caching, camera QR scanning, and
> install UX — a TWA packages exactly that into native Android chrome-free form.

---

## 0. Why this works here (existing foundation)

| Already in repo | Where | Role in the Android build |
|---|---|---|
| Web App Manifest | `src/app/manifest.ts` | Bubblewrap consumes this URL directly (`init --manifest`) |
| Service worker | `public/sw.js` + `ServiceWorkerRegister` in `src/app/layout.tsx` | Installability requirement + offline behavior inside the APK |
| Install UX | `src/components/mobile/{InstallPrompt,InstallSettingsButton,installInstructions}.tsx`, `hooks/useInstallPrompt.ts` | `beforeinstallprompt` already handled on the web side |
| Offline scan / sync | `src/lib/mobile/{cache,scan,sync,storage,network-status.ts}` | Works identically when launched from the APK |
| Push | `src/lib/mobile/push`, VAPID env keys (see CLAUDE.md) | Notifications work in the TWA |

## 1. Decisions & rationale

| Decision | Choice | Why |
|---|---|---|
| Packaging | **TWA (Trusted Web Activity)** | Zero code duplication; site content *is* the app; Chrome renders it fullscreen |
| Generator | **Bubblewrap CLI** (not PWABuilder GUI) | Scriptable, precise control of `twa-manifest.json` |
| Distribution | **Sideload signed APK** | Personal device now; Play Store can reuse the same artifacts later ($25 account, same keystore discipline) |
| Rejected | Capacitor / Expo rewrite | Two codebases to keep aligned; no native capability currently needed beyond what web APIs provide |

## 2. Prerequisites (one-time machine setup)

```powershell
winget install Microsoft.OpenJDK.17        # JDK 17
# Android Studio (SDK only is fine) — set ANDROID_HOME, accept licenses
npm i -g @bubblewrap/cli
bubblewrap doctor                          # must pass before init
```

## 3. Repo-side changes (do these first)

1. **`/.well-known/assetlinks.json` route** — Next.js route handler serving the
   Digital Asset Links JSON with `Content-Type: application/json`. Dot-folders in
   `public/` are unreliable across hosts, hence a route. Content = Bubblewrap
   output from step 4 below (contains the signing cert SHA-256).
2. **Manifest pre-flight** — verify `src/app/manifest.ts` has: 512×512 icon,
   a **maskable** variant, correct `name`/`short_name`, and `theme_color`
   (becomes the Android splash/status bar). Brand options: flame `#FF3D1F`,
   cream `#F5F0E8`.
3. **Lighthouse PWA audit** of the deployed URL — fix any installability gaps
   (Bubblewrap validates the same criteria).

## 4. Generate the project

```powershell
bubblewrap init --manifest https://asikko.com/manifest.webmanifest
```

Prompts → suggested answers:
- Package id: `com.asikko.app`
- App name: `Asikko`
- Splash/display background: brand cream or flame (from manifest theme)

⚠️ **Keystore:** `bubblewrap init` generates the signing key. Back up the
`.keystore` file AND its passwords immediately (password manager + offline
copy). A lost keystore means the app can never be updated.

## 5. Link site ↔ app

Bubblewrap prints the `assetlinks.json` payload after init/build. Wire it into
the step-3 route, deploy, then verify:

- `https://asikko.com/.well-known/assetlinks.json` returns the JSON
- Statement List checker (search "assetlinks verifier" / `adb shell pm ...`)
  reports the statement matches

Until this verifies, the APK opens with a browser URL bar.

## 6. Build & sideload

```powershell
bubblewrap build     # → app-release-signed.apk (+ .aab for future Play)
```

Install on phone (either):
- Copy APK to device (Drive/USB/messaging), tap it, approve "Install unknown apps" once
- Or `adb install -r app-release-signed.apk`

## 7. Verification checklist

- [ ] Launches fullscreen — **no URL bar** (proves asset links verified)
- [ ] Launcher icon + splash use brand colors from the manifest
- [ ] Login (Supabase auth) completes inside the app
- [ ] Checkout flow + Transactpay payment works
- [ ] Organizer QR scan opens the camera and validates a ticket
- [ ] Push permission prompt appears; test notification arrives (VAPID keys set)
- [ ] Airplane mode → offline scan page still functions (`sw.js` cache)
- [ ] Android back button behaves sanely within SPA routes

## 8. Release/update loop

1. Bump `versionCode` / `versionName` in `twa-manifest.json`
2. `bubblewrap build`
3. Re-sideload the new APK (same keystore, always)

If Play Store publishing is ever added: upload the `.aab` to an internal
testing track using this same keystore + the same assetlinks verification.
Note: selling **real-world event tickets** via Transactpay complies with Play
billing policy (physical experiences ≠ digital goods).

## 9. Notes & edge cases

- **TWA needs HTTPS + live domain** — run against production (or a deployed
  preview domain with its own assetlinks entry); `localhost` cannot host a valid TWA.
- **Supabase auth redirects** — unchanged; TWA traffic is ordinary HTTPS web traffic.
- **iOS parity** — the same PWA installs via Safari Share → Add to Home Screen;
  an App Store presence would need a separate wrapper later (out of scope).
- **sw.js updates inside TWA** — `UpdatePrompt` component already surfaces
  service-worker refreshes; verify it triggers after deploying new versions.
