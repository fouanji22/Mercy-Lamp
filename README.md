# Mercy Lamp

Bible reader and AI sermon builder for iPhone, Android and the web, published by Kongle Ministries.
One Expo (React Native) codebase. See the build plan doc for phases, costs and decisions.

## Run it

```
npm install
npx expo start          # press w for web, or scan the QR code with Expo Go
npm run typecheck
npm run export:web      # static website in dist/
```

## Layout

- `src/app/` screens (Expo Router): `index.tsx` reader, `sermon.tsx`, `account.tsx`
- `src/lib/bible.ts` books, versions, reference parsing, loading and offline download
- `src/lib/storage.ts` offline storage on phones (files), `storage.web.ts` on the web (IndexedDB)
- `public/bible/<version>/<book index>.json` public-domain Bible text (KJV, WEB): an array of chapters, each an array of verses

## Bible text on phones

Phones fetch Bible books from the website, then keep them offline. Set `expo.extra.bibleBaseUrl`
in `app.json` to the live website address (for example `https://mercylamp.org`) before building for the stores.

## Status

Phase 1 (foundations): reader, version switcher, verse lookup, offline download. Sign-in (phase 2) and the
sermon builder (phase 3) are placeholders.
