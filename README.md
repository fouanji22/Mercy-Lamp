# SermonForge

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

Phones fetch Bible books from the website, then keep them offline. Set `BIBLE_BASE_URL` in
`src/lib/config.ts` (or `EXPO_PUBLIC_BIBLE_BASE_URL`) to the live website address (for example `https://sermonforge.kongletech.com`) before building for the stores.

## Accounts (Supabase)

Run `supabase/migrations/*.sql` in the Supabase SQL Editor. Public project settings live in `src/lib/config.ts`.
Secrets (service_role key, Claude API key) never go in the app: they live in Supabase Edge Function secrets.

## Online versions (API.Bible and YouVersion)

`supabase/functions/bibles` fetches copyrighted versions from two official services. Either works alone.

| Service | Secret | Good for | Limit |
| --- | --- | --- | --- |
| [API.Bible](https://docs.api.bible) | `API_BIBLE_KEY` | NKJV, NLT (three copyrighted versions on the free plan) | 5,000 calls a month |
| [YouVersion Platform](https://developers.youversion.com) | `YVP_APP_KEY` | the versions on bible.com whose publishers allow it, such as NIV | per hour |

The app lists whatever the keys are licensed for, so adding a version to a key needs no code change.

1. Save one or both keys as Edge Function secrets in Supabase.
2. Run `supabase/migrations/0003_bible_cache.sql` in the SQL Editor. It saves API.Bible chapters so they use fewer calls.
3. Deploy the function: `supabase functions deploy bibles --no-verify-jwt`.

These versions are read online only. They are never downloaded or sent to the sermon builder, and their copyright notice always
shows under the text. API.Bible text is refreshed every 14 days (its limit is 30) and each view is reported to it, as it requires.
YouVersion text is reused only as long as its `Cache-Control` allows. `npm run test:bibles` runs the tests.

## Status

Phase 1 (foundations): reader, version switcher, verse lookup, offline download. Sign-in (phase 2) and the
sermon builder (phase 3) are placeholders.
