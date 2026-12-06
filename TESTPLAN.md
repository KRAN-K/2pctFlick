# Stage 1 — 4KHDHub provider PoC (untested)

Scope: one bundled provider only. WebViewScraper, useServers, built-in/custom server
definitions, and the normal player flow are not changed.

## Runtime

- Provider source is bundled from TheARCreactorGUY/Plugins:
  https://github.com/TheARCreactorGUY/Plugins/blob/main/providers/4khdhub.js
- The adapter runs the reviewed script in Hermes with a CommonJS wrapper and
  globalThis.__CALL_ARGS__. This is not an isolated QuickJS sandbox.
- Hermes supplies fetch, Promise, timers, URL and globalThis. 4KHDHub does not
  itself call crypto.subtle, but the native WebCrypto shim is installed at app
  startup for the plugin contract.
- react-native-quick-crypto install() supplies crypto.subtle. app.json contains
  the Expo config plugin; no Metro alias is required for this PoC.
- React Native fetch may not implement redirect: "manual" like browser fetch.
  If the Pixel Cloud redirect branch fails, use the device logs to identify it.

## Build

From the repository root:

```bash
git checkout provider-poc
npm install
npx expo prebuild
npx expo run:android
```

For a release APK:

```bash
npx expo run:android --variant release
```

This dependency is native: Expo Go will not work. If your native folders need
regeneration, run `npx expo prebuild --clean` only after backing up any local
native customizations. For iOS, run prebuild, then `cd ios && pod install`,
then build in Xcode.

## Test

1. Open Stats.
2. Long-press the greeting/title at the top for about 1.2 seconds.
3. On the hidden 4KHDHub Provider PoC screen, leave TMDB ID **693134**
   (Dune: Part Two, 2024) or enter another movie ID.
4. Tap **Run 4KHDHub + Play Best**.

Expected log markers:

- `[ProviderPoC] START tmdbId=693134`
- `[ProviderPoC] provider=4khdhub ...`
- `[4KHDHub] Discovered N stream(s)`
- `[ProviderPoC] RESULTS` containing candidate URLs, quality, format and headers.

The PoC chooses highest parsed quality, then lowest provider priority, and
hands the direct URL plus provider headers to PlayerCore.

## Success

A candidate must be an HTTPS direct CDN URL, not a 4KHDHub, Greenmotors,
HubCloud or embed page URL. PlayerCore must then start native playback. A URL
being resolved is not enough; confirm that video actually plays.

## Untested / known risks

Dependency installation, prebuild, TypeScript compilation, runtime execution,
redirect handling, provider availability and native playback are untested.
Some MKV/HEVC/Atmos releases may not decode on every device. Provider domains
and anti-bot behavior can change. Review the upstream provider repository's
licensing before distributing builds outside personal testing.
