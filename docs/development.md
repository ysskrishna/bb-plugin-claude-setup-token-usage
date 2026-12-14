# Development

```sh
npm ci
npm run check   # lint, format, Knip, types, unit tests, script tests, build
```

Install your working copy into BB with `bb plugin install /path/to/bb-plugin-claude-usage --yes`,
then `bb plugin build` and `bb plugin reload claude-usage` after each change, or run
`bb plugin dev .` to rebuild and reload on every save. This is your real BB: the
plugin reacts to your real threads and makes real Haiku calls.

## Trying it

- `bb plugin logs claude-usage` shows each check: why it started, why it was skipped
  (the 10 minute and 30 second throttles) and the result.
- `bb plugin rpc call claude-usage provider-usage.v1.listResources` lists the entry, and
  `bb plugin rpc call claude-usage provider-usage.v1.getResource` with
  `{"resourceId":"claude-code-setup-token","refresh":true}` runs a check on demand.
- `bb settings usage` reads only bb's core sources, so it never shows this plugin's entry.
  The Provider usage card does, and only while bb's built-in Provider usage plugin is enabled.

## How the token reaches the call

`CLAUDE_CODE_OAUTH_TOKEN` lives in bb's write-only machine environment. Plugin
code cannot read it and bb's plugin host does not receive it, but terminals,
commands and agent turns on the machine do. The plugin checks `process.env` first and
calls `claude` directly if the token is there. Otherwise it creates a terminal on the
primary machine, runs `claude` with its output redirected into a private temporary
directory, waits for the terminal to exit, reads the files and closes the terminal.
Never print the environment or the token while working on this.

## Layout

- `src/parse.ts`: reads the `rate_limit_event` windows from `claude` stream-json output.
- `src/collector.ts`: the throttles, the in-flight check and the saved reading.
- `src/usage.ts`: maps a reading to a `provider-usage.v1` result.
- `src/contract.ts`: the `provider-usage.v1` RPC contract.
- `src/server-claude.ts`: runs `claude`, directly or in a machine terminal.
- `src/server.ts`: wires events, storage and RPC handlers.
