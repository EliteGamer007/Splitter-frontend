# Splitter frontend

The Next.js client for a team-built federated social network. [Explore public posts](https://splitter-social.vercel.app/?page=explore) or [watch a reply survive a server crash](https://splitter-social.vercel.app/outage) without creating an account.

### Engineering contribution · S Sanjeev Srinivas

I built the [messaging UI](https://github.com/EliteGamer007/Splitter-frontend/commit/f2298b9) and [verified recipient-side decryption](https://github.com/EliteGamer007/Splitter-frontend/commit/66c58bc) in separate browsers. I also [made the Go API commit public replies and delivery requests together](https://github.com/EliteGamer007/splitter/commit/825a570). In controlled local crashes after a successful save, missing replies fell from 8/20 to 0/20.

- [Walkthrough and recording](docs/OUTAGE.md) · The 72-second illustration works offline after loading.
- [Failure experiment](https://github.com/EliteGamer007/splitter/blob/main/docs/RECOVERY.md) · Two local servers, three failure modes and raw measurements. The public site runs one primary API.
- [Browser recovery](docs/BROWSER_RECOVERY.md) · Verify that a recipient can decrypt old messages after restoring keys on a fresh device.
- [Team upstream](https://github.com/Jaswita/Splitter-frontend) · [Go backend](https://github.com/EliteGamer007/splitter/tree/main)

## Features

- Feed, photo posts, likes, reposts, bookmarks, nested threads, hashtags and search.
- Profiles, follow approval, circle visibility and expiring stories.
- Password and Ed25519 challenge-response login.
- Browser-encrypted DMs, account/origin-scoped keys, and passphrase-encrypted key recovery exports.
- Configurable instance selection, federation inspection, and role-guarded moderation/admin pages.
- Shareable query-based page URLs with browser back/forward support; responsive light/dark layouts.
- Loading, empty and error states, bounded requests, and unread polling that pauses while hidden or offline.

These screens use the real Go/Echo API. A second peer and an AI provider are optional; they are not required for the main social workflow.

## Run

Use Node.js **22.13+ and below 25**, and npm with the checked-in lockfile.

```sh
npm ci
```

Create `.env.local` for your backend:

```env
NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1
NEXT_PUBLIC_INSTANCE_1_URL=http://localhost:8000/api/v1
NEXT_PUBLIC_INSTANCE_2_URL=
```

```sh
npm run dev
```

Open [localhost:3000](http://localhost:3000). Browser cryptography requires HTTPS or localhost. Configure the backend CORS allowlist for the frontend origin. For the hosted primary, use `https://splitter-m0kv.onrender.com/api/v1` for both primary API variables and rebuild.

## Checks and release

```sh
npm run check
```

This runs ESLint, TypeScript, Jest and the optimized Next.js build. Playwright browser flows are separate: `npm run test:e2e`. Full API browser checks require `LOCAL_API_E2E=1` and an explicitly started disposable backend at `127.0.0.1:18000`; they must not target the public demo.

Vercel builds with `npm run build`. Public environment variables are embedded at build time. Confirm the intended repository, revision and production alias when releasing; a local build does not update the live site.

## Security and recovery

Private message keys remain in the browser and are scoped to the selected API origin and account. Logout clears session/private caches and queued messages while retaining recovery material needed to read historical messages. Export an encrypted recovery backup from Security before clearing browser storage or moving devices. Password login cannot recover an encryption private key that was never backed up.

Ed25519 is used for signing identity; message encryption uses separate P-256 key material. Encrypted sends and edits omit plaintext. Recovery imports verify the key pairs and the authenticated account before use.

## Layout

[Frontend guide](docs/README.md) · [Testing](docs/TESTING.md) · [Browser recovery](docs/BROWSER_RECOVERY.md)

`app/page.tsx` controls page navigation. `components/pages` holds feature views, `components/ui` shared UI, and `lib` the API client, scoped browser state and cryptography. URL state selects pages such as `/?page=home`, `/?page=profile&userId=...` and `/?page=thread&postId=...`.

This is a team course project, developed from the [team upstream repository](https://github.com/Jaswita/Splitter-frontend). This fork hosts the repaired portfolio deployment. Credit the team and identify your own contributions when presenting it. See the backend repository's deployment guide and demo walkthrough for the complete system.

## Two-server browser check

This optional test opens the same conversation on desktop and mobile using separate browser contexts. It checks the origin label, author, count and content on first load and refresh. Only local requests are allowed.

1. In the frontend checkout, run `npm ci`, `npx playwright install chromium`, then `npm run build` and `npm start -- -H 127.0.0.1 -p 3017`. For an existing Chrome installation set `PEER_BROWSER_CHANNEL=chrome` in the backend test shell instead of installing Chromium.
2. In the [backend checkout](https://github.com/EliteGamer007/splitter/blob/main/docs/TWO_PEERS.md), set `TEST_DATABASE_URL` to the disposable local PostgreSQL URL with database creation privileges. Set `PEER_BROWSER_SCRIPT` to the absolute path of this repository's `__tests__/e2e/support/check-peer-threads.mjs`.
3. Run `go test -count=1 -v ./tests/peers`. Expect one visible reply after both deliveries. The peers are independent Go processes. The test uses a local Next.js production build and does not need hosted accounts.

The browser reads the current API thread even when opened from a timeline card. Incoming Notes display the originating host. Use the original post composer to respond. Remote Notes are separate posts and cannot serve as local nested reply IDs.
