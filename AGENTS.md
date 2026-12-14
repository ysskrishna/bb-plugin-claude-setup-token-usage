# Working in Claude Setup Token Usage

## Scope

Claude Setup Token Usage publishes a `provider-usage.v1` source so bb's Provider usage card
shows Claude's 5-hour and weekly limits when Claude Code is signed in with a
`claude setup-token` token. bb owns the card, providers and the machine
environment. Reuse those.

Out of scope, do not build: other providers; cost tracking; a custom settings
page or button (the card's Refresh already calls `getResource` with
`refresh: true`); timer polling; reading or storing the token; editing Claude
Code settings.

The token is never read, logged, stored or printed. Public text, fixtures and
screenshots use demo values only.

## Architecture

- Server entry: `src/server.ts`. Pure modules live in `src/*.ts`:
  `parse.ts` (limit windows from stream-json), `collector.ts` (throttles and the
  saved reading), `usage.ts` (reading to card result) and `contract.ts` (RPC
  schemas). `host-contract.ts` is the RPC contract between the server and the host
  entry, `host.ts` is the host entry and `claude-run.ts` runs `claude` and is
  imported only by the host entry. Server-only modules are named
  `src/server-*.ts`. `biome.json` enforces the boundaries.
- Decisions are pure functions with unit tests. The server only gathers facts
  from bb and applies the verdict.
- Refresh policy: a finished Claude Code turn (`thread.idle`, `thread.failed`)
  starts a check only when `autoRefresh` is on and the last attempt is older than
  `autoRefreshMinutes` (default 10, 1 to 1440, read on every turn, bad values fall back to 10); `getResource`
  with `refresh: true` is throttled to 30 seconds; `refresh: false` serves the
  saved reading and never starts a call. A failed attempt counts toward the
  throttle. Keep the last good windows when a check fails.
- The plugin lists no resource and makes no call unless the machine holds a
  `CLAUDE_CODE_OAUTH_TOKEN` that starts with `sk-ant-oat` and bb's own Claude Code
  usage source does not work. Windows past `resetsAt` are not shown as current. A
  failed refresh with windows left throws "Last check failed: ..." so the card
  shows it beside the cached windows.
- The call: `claude -p --model haiku --max-turns 1` from a temporary directory with
  `--strict-mcp-config`, `--disable-slash-commands`, `--no-session-persistence`
  and `--setting-sources local`, through `execFile` with a 30 second timeout and
  kill, inside the host entry (`src/host.ts`). The call, the
  built-in usage lookup and the one published resource are all scoped to the primary
  machine; a turn on another machine triggers nothing. No terminals.
- State is one KV row in plugin storage (`reading`). Changing a stored shape needs
  a parse that accepts the old one.
- Keep `engines.bb` open-ended (`>=` the oldest tested bb) and the SDK pinned
  exactly.
- The display name is Claude Setup Token Usage. The npm package is `bb-plugin-claude-setup-token-usage`.
  The marketplace ID and the runtime ID are `claude-setup-token-usage`.

## Checks and changes

- Keep changes focused. Commit verified slices on a task branch. Follow the PR
  template; do not merge without the user's request. No AI authors or
  attribution trailers.
- Run `npm ci` in a fresh checkout to install the hooks. Run `npm run check`
  before and after source changes: lint, formatting, Knip, types, unit tests,
  script tests and build.
- Remove unused imports and exports; do not add Knip exceptions for dead code.
  Production files and scripts stay within 500 lines, tests within 1,000.
- Prove a regression test fails before its fix.
- Keep machine configuration, credentials, private notes and live conversation
  screenshots out of this public repository. See
  [docs/development.md](docs/development.md).

## Tag-based releases

- A package version is manifest metadata, not proof of publication. Keep
  unreleased work on the planned stable X.Y.Z version and tie the README
  release badge to GitHub Releases. Only stable vX.Y.Z tags are supported.
- Prepare a release on a branch: `npm version X.Y.Z --no-git-tag-version`, put
  the shipped notes under a nonempty `## [X.Y.Z]` section in `CHANGELOG.md`,
  and review through a PR. Verify both lockfile version fields match.
- Release preparation also sets the README "Install from GitHub" command to the
  new version's range, `@semver:^X.Y.Z`. Never write an exact `@vX.Y.Z` tag there:
  bb pins exact tags.
- Only after the release preparation is merged and publication is authorized,
  tag that commit with `git tag -a vX.Y.Z -m 'Release vX.Y.Z'` and push the tag.
- `.github/workflows/release.yml` accepts stable `vX.Y.Z` tags included in
  `main`, checks the manifest versions and the plugin, then uses the pinned
  `ysskrishna/changelog-release-action` to publish the matching changelog
  notes. No tag is created by CI and no release by a normal push or PR.
- The marketplace lists releases itself; no registry PR. See
  `docs/marketplace.md`. Never retag an existing release to repair it.
