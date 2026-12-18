# What happens to a public reply during an outage?

Open the illustrated walkthrough at `/outage` on a local build or use the link under **How Splitter works**. The [captioned recording](./splitter-outage.webm) runs for 74 seconds including the opening and closing frames. Both show a synthetic conversation between Alice and Bob. The player makes no calls to a Splitter API.

| Time | Question |
| --- | --- |
| 0:00 | What happens when the servers use separate databases? |
| 0:08 | How could a crash lose a delivery after a successful save? |
| 0:16 | Which two writes now commit together? |
| 0:24 | How does the worker handle a 503 response? |
| 0:32 | What survives a worker restart? |
| 0:40 | How does the reply find its parent on another server? |
| 0:48 | Why send the same request again? |
| 0:56 | What keeps Alice from seeing duplicate replies? |
| 1:04 | What limits the delivery guarantee? |

See [the peer tests](https://github.com/EliteGamer007/splitter/tree/main/tests/peers) and [recovery results](https://github.com/EliteGamer007/splitter/blob/main/docs/RECOVERY.md) for the server evidence. The public site has one hosted primary. These failure cases use disposable local peers.

## Reproduce the recording

Use Node.js 22.13 or later in the supported range. In the frontend checkout, start a local production build.

```sh
npm ci
npx playwright install chromium
npm run build
npm run start -- --hostname 127.0.0.1 --port 3038
```

In a second terminal in the same directory, run the recorder.

```sh
node scripts/record-outage.mjs
```

The recorder opens Chromium with a fresh profile and captures a 1280 × 720 WebM in `.cache/splitter-outage.webm`. It permits only the local origin and blocks API calls. Stop the local server after recording.

The browser regression test exercises the landing link, playback, seeking, replay, reduced motion and the absence of API requests.

```sh
npm run test:e2e -- outage.spec.ts
```
