# Frontend tests

Run commands from the frontend root after installing dependencies with npm ci.

| Goal | Where to start |
| --- | --- |
| Check the release locally | Run npm run check. See [release checks](../README.md#checks-and-release). |
| List Jest tests without running them | npx jest --listTests --runInBand |
| Inspect browser coverage | npx playwright test --list |
| Recover a conversation on a second device | Follow [browser recovery](BROWSER_RECOVERY.md) with disposable PostgreSQL. |
| Verify the same reply across two servers | Follow the [peer thread check](../README.md#two-server-browser-check). |

[Browser support](../__tests__/e2e/support/) contains the local Compose stack and the two scripts invoked by Go peer tests. The scripts need input from the backend harness. Running them directly will not create peer sessions. Keep browser traces and coverage reports local.
