# Development

```sh
npm ci
npm run check   # lint, format, Knip, types, unit tests, script tests, build
```

Install your working copy into BB with `bb plugin install /path/to/bb-plugin-claude-setup-token-usage --yes`,
then `bb plugin build` and `bb plugin reload claude-setup-token-usage` after each change, or run
`bb plugin dev .` to rebuild and reload on every save. This is your real BB: the
plugin reacts to your real threads and makes real Haiku calls.

## Trying it

- `bb plugin logs claude-setup-token-usage` shows each check: why it started, why it was skipped
  (the automatic interval, automatic checks being off, and the 30 second throttle) and the result.
- `bb plugin rpc call claude-setup-token-usage provider-usage.v1.listResources` lists the entry, and
  `bb plugin rpc call claude-setup-token-usage provider-usage.v1.getResource` with
  `{"resourceId":"claude-code-setup-token","refresh":true}` runs a check on demand.
- `bb settings usage` reads only bb's core sources, so it never shows this plugin's entry.
  The Provider usage card does, and only while bb's built-in Provider usage plugin is enabled.

## How the token reaches the call

`CLAUDE_CODE_OAUTH_TOKEN` lives in bb's write-only machine environment. The plugin
server cannot read it, but the plugin host entry (`src/host.ts`) runs on the
machine and receives it. The server asks the host entry two things: `inspect`
(a boolean, is a setup token present) and `check` (run `claude` and return its
output). The host entry runs `claude` with `execFile`, a 30 second timeout and kill, and
refuses to run unless the token starts with `sk-ant-oat` and no other login variable is set. Never print the
environment or the token while working on this.

## Layout

- `src/parse.ts`: reads the `rate_limit_event` windows from `claude` stream-json output.
- `src/collector.ts`: the throttles, the in-flight check and the saved reading.
- `src/usage.ts`: maps a reading to a `provider-usage.v1` result.
- `src/contract.ts`: the `provider-usage.v1` RPC contract.
- `src/host-contract.ts`: the RPC contract between the server and the host entry.
- `src/host.ts`: the host entry; `src/claude-run.ts` runs `claude` for it.
- `src/server.ts`: wires events, storage and RPC handlers.
