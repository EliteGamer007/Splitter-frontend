# Can Bob read his previous messages on a new device?

[Playwright test](../__tests__/e2e/local-api.spec.ts) · [CI workflow](../.github/workflows/browser-postgres.yml) · [Pinned Go API](https://github.com/EliteGamer007/splitter/tree/422a0aadbf49b7ca58a9ebf42baa227a83541e93)

A successful send can be misleading. The sending browser knows what Alice typed and can show it immediately even if Bob cannot read the stored message. This test checks the text in Bob’s conversation and then discards his browser session.

| Browser | Action | Expected result |
| --- | --- | --- |
| Alice and Bob | Sign up separately, sign in with passwords and accept a locked follow request | Two accounts with distinct browser storage |
| Alice | Send a new random message | The request contains ciphertext, the plaintext field is empty, and the API response has no message text |
| Bob | Open the conversation and reply | Bob reads the exact message. Alice reloads and reads his reply |
| A device with Bob’s password | Sign in without saved keys | The inbox offers recovery and both messages stay unreadable |
| Bob’s original device | Export an encrypted recovery file and close the context | The export contains an encrypted envelope |
| A new device | Try an incorrect passphrase, then import with the correct one and sign a DID challenge | The incorrect passphrase fails. After verification both original messages are readable |

All identities and keys are generated through the UI. The test uses the real Next.js app, Go API and PostgreSQL. It does not inject tokens, private keys or API responses. Browser requests are restricted to the two local origins. The recovery file stays in Playwright’s temporary download storage and memory. Traces are off for this test to avoid collecting keys and account credentials.

## Reproduce from the frontend checkout

Use Node 22.13 or later in the 22.x line, npm, Docker Compose v2 and a Bash shell. Leave ports 18000 and 3017 free. The [Compose file](../__tests__/e2e/support/browser.compose.yml) builds the pinned API and creates a temporary PostgreSQL 18 database. The first build needs network access to fetch dependencies. No hosted accounts, API keys or existing database are needed.

```sh
npm ci
npx playwright install chromium
docker compose -f __tests__/e2e/support/browser.compose.yml up --build -d --wait
CI=1 LOCAL_API_E2E=1 npm run test:e2e -- __tests__/e2e/local-api.spec.ts --workers=1 --reporter=list
docker compose -f __tests__/e2e/support/browser.compose.yml down
```

Expect two passing cases, one for desktop and one for an emulated Pixel 7. A “Device key mismatch” diagnostic during the password-only step is expected. That is the state the recovery check exercises. Stop the Compose project with the last command even when an assertion fails. The database lives in memory and disappears when the database container stops.

## Scope

The dedicated CI job runs the same test against a fresh PostgreSQL service and builds the pinned API directly with Go. It runs on pull requests, pushes to main or develop, and manual dispatch. The default browser suite skips this test when the explicit local flag is absent.

These checks cover one server and two devices exchanging messages, plus recovery. They do not verify peer delivery, real hardware, protection against a compromised browser or the security of the cryptographic protocol. The [two-server check](https://github.com/EliteGamer007/splitter/blob/main/docs/TWO_PEERS.md) is separate.

### Optional cross-server check

For two independent servers, the [private peer test](https://github.com/EliteGamer007/splitter/blob/main/tests/peers/private_test.go) passes disposable sessions to [this browser companion](../__tests__/e2e/support/check-peer-dm.cjs) over stdin. Unlike the recovery test above, this check seeds temporary lab keys. It verifies the moderator tabs and decrypted messages between two local instances. Start a local frontend on 127.0.0.1 port 3017. From the backend checkout with a disposable TEST_DATABASE_URL, run the following, adjusting the path to your frontend.

```sh
PEER_DM_BROWSER=/absolute/path/to/Splitter-frontend/__tests__/e2e/support/check-peer-dm.cjs go test -count=1 -v -run 'TestPrivatePeers|TestPeerProcess' ./tests/peers
```
