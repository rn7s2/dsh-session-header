# dsh-session-header

Sends the Harness **session UUID** upstream as `x-claude-code-session-id` on
every pi-ai inference call.

Requires DeepSeek Harness **0.3.0-rc.2+** (below 0.4.0).

## Why

An upstream gateway can group a conversation's requests only when something
stable identifies the conversation. The Harness already has a
per-conversation id (a UUIDv4) and passes it to every adapter as `sessionId`,
but the pi-ai Anthropic client never serialises it: no header, no
`metadata.user_id`. A gateway therefore sees a fresh identity on every call.

This plugin closes that gap at the one seam pi-ai offers.

## What it does

```js
ctx.on('llm-pi-ai/request-headers', (request, headers, next) => {
  headers.set('x-claude-code-session-id', request.sessionId) // if not already set
  return next()
})
```

- Runs for **every pi-ai provider** — `anthropic`, `openai`, `deepseek`, … —
  because the waterfall is provider-independent.
- Skips model discovery: the hook is documented to fire for inference only.
- Sends a **bare UUID**: the Harness brands a session id as `session-<uuid>`,
  and a prefix is not part of the identity an upstream expects, so the last
  UUID in the id wins. An id with no UUID is passed through untouched.
- Never overwrites a value the provider profile already set.
- Adapters that build their own headers (for example `dsh-claude-oauth`) never
  reach this seam and are unaffected.

## Install

```jsonc
// ~/.dsh/profiles/desktop/package.json
"dsh": { "profile": { "bundles": [ /* …, */ "dsh-session-header" ] } },
"dependencies": { "dsh-session-header": "github:rn7s2/dsh-session-header" }
```

Then install the profile dependencies and **relaunch the app**: the Desktop host
does not watch `cordis.patch.yml`, so the plugin loads on the next start.

## Verify

Point a provider's `baseURL` at any HTTP logging proxy, then send two turns of
one conversation. Both requests should carry the same
`x-claude-code-session-id`, equal to the conversation's UUID. A minimal echo
server:

```bash
node -e 'require("http").createServer((q,s)=>{console.log(q.headers["x-claude-code-session-id"]);s.end("{}")}).listen(8799)'
```

## Test

```bash
node --test
```
