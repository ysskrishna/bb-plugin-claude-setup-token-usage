Show Claude's 5-hour and weekly limits in bb's Provider usage card when Claude
Code is signed in with a `claude setup-token` token.

## What you get

- **A Claude entry in the Provider usage card** with the 5-hour and weekly
  windows: percent used, reset time, and when the limits were last checked.
- **No polling.** A check runs after a Claude Code turn finishes in any thread,
  and only if the last check is more than 10 minutes old.
- **Refresh on demand.** The card's Refresh button runs a check right away, at
  most once every 30 seconds.
- **Saved readings.** The last result is kept in plugin storage, so the card
  shows it after bb restarts. If a check fails, the previous reading stays and
  the error is shown next to it.
- **No duplicate.** When Claude Code's own usage source works (a normal Claude
  login), the plugin publishes nothing.

## How it works

Every Claude reply carries the 5-hour and weekly limits. The plugin runs one
tiny Haiku call, from a temporary directory with no MCP servers, slash commands,
session persistence or user settings, and reads the limits from its output. A
check stops after 60 seconds.

The setup token is a write-only value in bb's machine environment that plugins
cannot read. The plugin starts the call in a short-lived terminal session on bb's
primary machine, which receives the token, and reads the result from private
temporary files. The plugin never reads, logs or stores the token.

## Limits

- The card belongs to bb's built-in Provider usage plugin, which must be enabled.
- A setup-token account has no identity, so bb shows its own explanatory row next
  to the Claude Usage row.
- Reset times are shown as Claude reports them.
- Each check uses a small amount of Haiku usage from your Claude plan.

## Requirements

BB 0.52.0 or later. The npm package is `bb-plugin-claude-usage`; the marketplace
ID and runtime ID are `claude-usage`. For installation and release status, see the
[project README](https://github.com/ysskrishna/bb-plugin-claude-usage#readme).
