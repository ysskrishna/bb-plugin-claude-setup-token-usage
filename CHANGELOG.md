# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- A Claude entry in bb's Provider usage card with the 5-hour and weekly limits (percent used, reset time and last check) for Claude Code signed in with a `claude setup-token` token.
- Automatic checks after a Claude Code turn finishes, at most one every 10 minutes and never on a timer.
- Refresh from the card, at most one check every 30 seconds.
- The last reading is saved in plugin storage and survives a bb restart. A failed check keeps the previous reading and shows the error.
- The plugin publishes nothing when Claude Code's own usage source already works.
