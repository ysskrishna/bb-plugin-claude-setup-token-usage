# Claude Setup Token Usage

[![CI](https://github.com/ysskrishna/bb-plugin-claude-setup-token-usage/actions/workflows/ci.yml/badge.svg)](https://github.com/ysskrishna/bb-plugin-claude-setup-token-usage/actions/workflows/ci.yml)
[![GitHub release](https://img.shields.io/github/v/release/ysskrishna/bb-plugin-claude-setup-token-usage?label=release)](https://github.com/ysskrishna/bb-plugin-claude-setup-token-usage/releases)
[![BB Marketplace](https://img.shields.io/badge/BB-Marketplace-181717)](https://getbb.app/marketplace/claude-setup-token-usage)
[![Context7](https://img.shields.io/badge/Context7-docs-18181B)](https://context7.com/ysskrishna/bb-plugin-claude-setup-token-usage)
[![Ask DeepWiki](https://img.shields.io/badge/DeepWiki-ask-18181B)](https://deepwiki.com/ysskrishna/bb-plugin-claude-setup-token-usage)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue)](LICENSE)
[![Author site](https://img.shields.io/badge/author-ysskrishna.space-informational)](https://ysskrishna.space)

A [BB](https://getbb.app) plugin that shows Claude's 5-hour and weekly limits in bb's Provider usage card when Claude Code is signed in with a `claude setup-token` token.

With a setup token, bb's own Claude Code usage source cannot read plan usage. Claude Setup Token Usage fills the gap with one tiny Haiku call, only after a Claude Code turn finishes and only when the last check is older than the interval you choose (10 minutes by default). You can turn automatic checks off and use the Refresh button only.

![Provider usage card with the Claude 5-hour and weekly limits](docs/screenshots/marketplace-overview.png)

## Features

| Feature | What it does |
| --- | --- |
| **5-hour and weekly limits** | Adds a Claude entry to the Provider usage card with the percent used, the reset time and when it was last checked. |
| **No polling** | There is no timer. A check runs after a Claude Code turn finishes in any thread, and only if the last check is older than the interval you set (10 minutes by default). You can turn automatic checks off. |
| **Refresh button** | The card's Refresh button runs a check right away, at most once every 30 seconds. It works whether automatic checks are on or off. |
| **Survives restarts** | The last reading is kept in plugin storage, so the card shows it after bb restarts without a new call. |
| **Keeps the last good value** | If a check fails, the previous reading stays and "Last check failed" is shown next to it. A window whose reset time has passed is not shown with its old percent. |
| **Steps aside when not needed** | The plugin only runs for a `claude setup-token` login. With a normal Claude login, an API key, Bedrock or Vertex it publishes nothing and makes no call. |

## How it works

Every Claude reply carries a `rate_limit_event` with the `five_hour` and `seven_day` windows. The plugin runs `claude -p` with the Haiku model and one turn, from a temporary directory, with no MCP servers, slash commands, session persistence or user and project settings, then reads those windows from the output. It finds `claude` on the machine's `PATH`, then in `~/.local/bin`.

- **Token.** The setup token is a write-only value in bb's machine environment. The call runs in a small plugin host entry on bb's primary machine, the only machine this plugin checks. The plugin only runs when `CLAUDE_CODE_OAUTH_TOKEN` is present and starts with `sk-ant-oat`, and none of `CLAUDE_CODE_USE_BEDROCK`, `CLAUDE_CODE_USE_VERTEX`, `CLAUDE_CODE_USE_FOUNDRY`, `ANTHROPIC_AUTH_TOKEN` or `ANTHROPIC_API_KEY` is set, because Claude Code uses those ahead of the setup token; otherwise it makes no call. It never reads, logs or stores the token.
- **No terminal.** The call does not open a terminal session and does not appear in the output of any thread.
- **Timeout.** A check stops after 30 seconds, inside the card's own 45 second refresh wait.
- **Duplicates.** A setup-token account has no account identity, so bb cannot merge this entry with the built-in Claude Code entry. The card shows both: bb's row explains that a setup token cannot read plan usage, and this row carries a "Setup token" badge and shows the limits.

## Settings

Two settings control the automatic checks. Open Settings > Installed plugins > Claude Setup Token Usage, or use `bb plugin config`.

| Setting | Default | What it does |
| --- | --- | --- |
| **Check automatically** (`autoRefresh`) | On | Check after a Claude Code turn finishes. Off: only the Refresh button checks, which saves the small Haiku cost of each automatic check. |
| **Minutes between automatic checks** (`autoRefreshMinutes`) | 10 | The minimum gap between automatic checks, from 1 to 1440 minutes. A value that is missing or out of range counts as 10. |

Checks still run only after a Claude Code turn finishes, never on a background timer, so the interval is a minimum gap and not a schedule. Changes apply to the next finished turn, with no restart. The Refresh button is unaffected by both settings and keeps its 30 second limit.

```sh
bb plugin config claude-setup-token-usage set autoRefresh false
bb plugin config claude-setup-token-usage set autoRefreshMinutes 30
bb plugin config claude-setup-token-usage unset autoRefreshMinutes
```

## Limits

- The Provider usage card is part of bb's built-in Provider usage plugin. Claude Setup Token Usage only shows up there while that plugin is enabled.
- Only the primary machine is checked. The card shows one entry, for that machine. A Claude Code turn on another machine does not trigger a check, and Refresh always reads the primary machine's limits.
- Reset times are shown as Claude reports them. A window that has already reset is hidden until the next check.
- Each check uses a small amount of Haiku usage from your Claude plan.
- Other providers are not covered.

## Installation

Requires **BB 0.52.0 or later**. The release badge above reflects published GitHub Releases.

Install from [BB Marketplace](https://getbb.app/marketplace/claude-setup-token-usage):

```sh
bb plugin install claude-setup-token-usage
```

<details>
<summary><b>Install from GitHub</b></summary>

Install the stable release from [Releases](https://github.com/ysskrishna/bb-plugin-claude-setup-token-usage/releases). Installing with a version range lets `bb plugin update` take new releases. An exact tag such as `@vX.Y.Z` is pinned and can only be changed by removing the plugin.

```sh
bb plugin install 'git:github.com/ysskrishna/bb-plugin-claude-setup-token-usage@semver:^1.1.1'
```

</details>

BB shows the source for confirmation before installing it. The npm package is `bb-plugin-claude-setup-token-usage`; the marketplace ID and runtime ID are `claude-setup-token-usage`.

<details>
<summary><b>Track development</b></summary>

```sh
bb plugin install git:github.com/ysskrishna/bb-plugin-claude-setup-token-usage@main
```

</details>

## Development

<details>
<summary><b>Build and check</b></summary>

```sh
git clone https://github.com/ysskrishna/bb-plugin-claude-setup-token-usage.git
cd bb-plugin-claude-setup-token-usage
npm ci
npm run check
```

The [development guide](docs/development.md) covers trying the plugin in your own bb. Tag-based releases follow [AGENTS.md](AGENTS.md#tag-based-releases).

</details>

## Project links

- [Releases](https://github.com/ysskrishna/bb-plugin-claude-setup-token-usage/releases) and [issues](https://github.com/ysskrishna/bb-plugin-claude-setup-token-usage/issues)
- [Security policy](SECURITY.md)
- [BB Marketplace](https://getbb.app/marketplace/claude-setup-token-usage) and [listing maintenance](docs/marketplace.md)

## Built and maintained by

Claude Setup Token Usage is built and maintained by:

| | Name | GitHub | Role |
| --- | --- | --- | --- |
| <img src="https://github.com/ysskrishna.png?size=120" width="60" height="60" alt="Y. Siva Sai Krishna"> | **Y. Siva Sai Krishna** | [@ysskrishna](https://github.com/ysskrishna) | Creator |

## Changelog

See [CHANGELOG](CHANGELOG.md) for release history and unreleased changes.

## Support

If you find this project helpful:

- ⭐ Star the repository
- 🐛 [Report issues](https://github.com/ysskrishna/bb-plugin-claude-setup-token-usage/issues)
- 🔀 Submit pull requests
- 💝 [Sponsor on GitHub](https://github.com/sponsors/ysskrishna)

## License

MIT © [Y. Siva Sai Krishna](https://github.com/ysskrishna) - see [LICENSE](LICENSE) for details.

---

<p align="left">
  <a href="https://github.com/ysskrishna">Author's GitHub</a> •
  <a href="https://linkedin.com/in/ysskrishna">Author's LinkedIn</a> •
  <a href="https://ysskrishna.space">Author's site</a> •
  <a href="https://github.com/ysskrishna/bb-plugin-claude-setup-token-usage/releases">Releases</a> •
  <a href="https://github.com/ysskrishna/bb-plugin-claude-setup-token-usage/issues">Report Issues</a>
</p>
