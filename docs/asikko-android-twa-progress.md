# Asikko Android TWA — Build Progress & Resume Guide

> **Status:** Build interrupted after successful Gradle compile. Signing step failed
> on a known Bubblewrap-on-Windows bug (see "Where we stopped"). This doc captures
> everything needed to resume cold. Companion plan: `docs/asikko-android-twa.md`.

---

## 1. Where we stopped

- `android/app-release-unsigned-aligned.apk` **exists (1.2 MB)** — `assembleRelease`
  + zipalign succeeded.
- Final signing (`apksigner`) failed: Bubblewrap runs java via `shell:true` and does
  not quote the JDK path, so `C:\Users\Baale Cruise\...` splits at the space →
  `'C:\Users\Baale' is not recognized as an internal or external command`.
- AAB was never built (build order stops at APK signing).

## 2. Environment map (all user-scope, no admin needed)

| Component | Location |
|---|---|
| JDK 17.0.20.1 (MS OpenJDK zip) | `%LOCALAPPDATA%\Programs\jdk-17\jdk-17.0.20.1+1` |
| Env vars | `JAVA_HOME` + PATH prefix set at **User** level |
| Android SDK | `%LOCALAPPDATA%\Android\Sdk` (build-tools 35 + 36.1.0, platforms;android-36 rev2, platform-tools, licenses accepted) |
| Bubblewrap CLI | global npm `@bubblewrap/cli`; config at `%USERPROFILE%\.bubblewrap\config.json` |
| Keystore | `android\asikko-release.keystore`, alias `asikko`, RSA 2048, valid 30y, dname CN=Asikko,OU=Mobile,O=Asikko,C=NG |
| Password | stashed in `%TEMP%\opencode\keystore-pw.txt` — **MOVE TO PASSWORD MANAGER NOW**, temp dirs get cleaned |

⚠️ **Do this first on resume:** copy the keystore + password into a password
manager and one offline location. Lost keystore = the app can never be updated.

## 3. Repo state

| File | State |
|---|---|
| `src/app/.well-known/assetlinks.json/route.ts` | Created. Serves Digital Asset Links for `com.asikko.app`. SHA-256 is a **zero placeholder** — replace after signing |
| `android/twa-manifest.json` | Complete: packageId `com.asikko.app`, host `www.asikko.com` (apex 308s to www — use www everywhere), name/launcher `Asikko`, dark theme `#0D0D0D` splash/status/nav (user choice), `enableNotifications: true`, shortcuts Tickets/Scan/Browse |
| `android/manifest-checksum.txt` | sha1 of twa-manifest.json — suppresses build's update prompt |
| `.gitignore` | **Needs android rules** (section 6) |

## 4. Resume steps (in order)

### Step 1 — Sign the APK (manual apksigner bypasses the bug)

```powershell
$pw = Get-Content "$env:TEMP\opencode\keystore-pw.txt"   # or from password manager
$jdk = "$env:LOCALAPPDATA\Programs\jdk-17\jdk-17.0.20.1+1"
$sdk = "$env:LOCALAPPDATA\Android\Sdk"
cd "<repo>\android"
& "$jdk\bin\java.exe" -jar "$sdk\build-tools\36.1.0\lib\apksigner.jar" sign `
  --ks asikko-release.keystore --ks-key-alias asikko `
  --ks-pass "pass:$pw" --key-pass "pass:$pw" `
  --out app-release-signed.apk app-release-unsigned-aligned.apk
& "$jdk\bin\java.exe" -jar "$sdk\build-tools\36.1.0\lib\apksigner.jar" verify --print-certs app-release-signed.apk
```

**Permanent alternative fix:** move the JDK to a space-free path (e.g.
`$env:LOCALAPPDATA\Programs\jdk17`) and update both `JAVA_HOME` (user env) and
`jdkPath` in `%USERPROFILE%\.bubblewrap\config.json`. Then plain
`bubblewrap build` works end-to-end for all future releases.

### Step 2 — Build & sign the AAB (for future Play Store)

```powershell
cd "<repo>\android"
.\gradlew.bat bundleRelease    # → app\build\outputs\bundle\release\app-release.aab
& "$jdk\bin\jarsigner.exe" -keystore asikko-release.keystore -storepass $pw -keypass $pw `
  -signedjar app-release-bundle.aab app\build\outputs\bundle\release\app-release.aab asikko
```

### Step 3 — Extract cert fingerprint → assetlinks route

```powershell
& "$jdk\bin\keytool.exe" -list -v -keystore android\asikko-release.keystore -alias asikko -storepass $pw
# copy the "SHA256:" value (colon-separated hex) into CERT_FINGERPRINTS in
# src/app/.well-known/assetlinks.json/route.ts, replacing the placeholder
```

### Step 4 — Deploy + verify link

1. Deploy site (assetlinks route goes live).
2. `curl https://www.asikko.com/.well-known/assetlinks.json` returns the JSON array.
3. Sideload APK → launch → **no URL bar** = digital asset links verified.
   Until verified, Chrome shows a normal browser bar over the TWA.

### Step 5 — Sideload & device checklist

Copy `app-release-signed.apk` to phone (Drive/USB), allow "Install unknown apps".
Then run through §7 of `docs/asikko-android-twa.md`: fullscreen launch, brand
splash/icon, Supabase login, Transactpay checkout, organizer QR scan, push
notification, airplane-mode offline scan, Android back button behavior.

## 5. Release/update loop (from now on)

1. Bump `appVersionCode` / `appVersion` in `android/twa-manifest.json`.
2. Recompute `manifest-checksum.txt` (sha1 hex of file bytes) — or delete it and
   answer `y` if running builds interactively.
3. Rebuild: with space-free JDK moved → `bubblewrap build`; otherwise repeat
   Steps 1–2 manually (gradlew assembleRelease, zipalign via
   `$sdk\build-tools\36.1.0\zipalign -v -f -p 4`, then apksigner).
4. Same keystore, always.

## 6. Pending repo hygiene

Add to `.gitignore` before any commit:

```gitignore
# Android TWA build artifacts + secrets
android/.gradle/
android/app/build/
android/build/
android/local.properties
android/*.keystore
android/*.keystore.backup*
android/app-release*.apk
android/app-release*.aab
```

Track in git: `android/twa-manifest.json`, `android/manifest-checksum.txt`,
`android/{build.gradle,settings.gradle,gradle.properties,gradlew*,store_icon.png}`,
`android/app/src/**`, `android/gradle/wrapper/**`.

## 7. Gotchas discovered (don't rediscover)

- **Piped stdin breaks Bubblewrap prompts** (Inquirer eats the whole stream as
  raw keystrokes). That's why init was replaced by: hand-written
  `twa-manifest.json` + manual keytool keystore + `bubblewrap update
  --skipVersionUpgrade` (fully non-interactive).
- **cmdline-tools layout:** extract zip so `<sdk>\bin\sdkmanager.bat` exists at
  SDK root (flat), NOT under `cmdline-tools\latest`. The zip's own
  `source.properties`/`NOTICE.txt` must be deleted from the SDK root or
  sdkmanager treats the whole SDK as a legacy package and enumerates nothing
  (Gradle then reports "Failed to find target with hash string 'android-36'").
- `build.gradle` pins AGP 8.9.1 / Gradle 8.11.1 / compileSdk 36 / minSdk 21 —
  matches installed platform 36 rev2.
- TWA host is **www.asikko.com**; assetlinks must be served there (route covers
  apex too, harmless).
