# Frontend architecture

## Opening a thread

A link such as /?page=thread&postId=… enters [app/page.tsx](../app/page.tsx). The page coordinates URL state, browser history and the [feature views](../components/pages/). Opening the thread requests current data through the [API client](../lib/api.ts), so a timeline preview can be refreshed independently. The peer browser check exercises a direct visit and reload on desktop and mobile.

## Choosing a server

[Server configuration](../lib/servers.ts) and [browser state](../lib/browserState.ts) separate the selected instance from the active view. The local API defaults in the [setup guide](SETUP.md) use port 8000. The browser calls the Go API over HTTP. The backend handles delivery to remote instances.

## Reading a private message

Start with [encrypted message handling](../lib/encryptedMessages.ts) and [browser cryptography](../lib/crypto.ts). Signing and message encryption use separate keys. The [recovery check](BROWSER_RECOVERY.md) walks through what happens when another device has the account session but lacks the original keys.
