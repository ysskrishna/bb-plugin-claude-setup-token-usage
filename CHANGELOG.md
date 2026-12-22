# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed

- CLAUDE.md now imports AGENTS.md, so Claude Code loads the repository rules.

## [1.1.1] - 2026-12-22

### Added

- Add Context7 and DeepWiki documentation badges to the README.
- Listed on [BB Marketplace](https://getbb.app/marketplace/claude-setup-token-usage) (version 1.1.0); install with `bb plugin install claude-setup-token-usage`. The listing status is recorded in `docs/marketplace.md`.

## [1.1.0] - 2026-12-15

### Added

- A "Check automatically" setting. Turn it off to check only with the Refresh button, which saves the small Haiku cost of each automatic check.
- A "Minutes between automatic checks" setting, from 1 to 1440 minutes (default 10). Checks still run only after a Claude Code turn finishes, so this is the minimum gap between checks. A missing or invalid value counts as 10.
- Both settings apply to the next finished turn with no restart. Refresh keeps working, at most once every 30 seconds, whatever the settings are.

## [1.0.0] - 2026-12-15

### Added

- A Claude entry in bb's Provider usage card with the 5-hour and weekly limits (percent used, reset time and last check) for Claude Code signed in with a `claude setup-token` token.
- Automatic checks after a Claude Code turn finishes, at most one every 10 minutes and never on a timer.
- Refresh from the card, at most one check every 30 seconds.
- The last reading is saved in plugin storage and survives a bb restart. A failed check keeps the previous reading and shows "Last check failed" beside it. Windows past their reset time are hidden until the next check.
- The plugin publishes nothing and makes no call unless Claude Code uses a setup token (`sk-ant-oat`), none of Bedrock, Vertex, Foundry, `ANTHROPIC_AUTH_TOKEN` or `ANTHROPIC_API_KEY` is set, and bb's own usage source does not work.
- The call runs in a plugin host entry with a 30 second timeout, on the primary machine only: turns on other machines trigger no check, and the card shows one entry for the primary machine. No terminal session is created.
- The row carries a "Setup token" badge so it differs from bb's own Claude Code row.
