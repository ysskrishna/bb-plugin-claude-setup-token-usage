# BB Marketplace listing

Claude Setup Token Usage is published to [BB Marketplace](https://getbb.app/marketplace/claude-setup-token-usage) from this
repository: no pull request to [get-bb/marketplace](https://github.com/get-bb/marketplace#get-listed) is needed.

Install from the listing with `bb plugin install claude-setup-token-usage`.

## Listing status

| Field | Value |
| --- | --- |
| Status | Listed |
| Listed version | 1.1.0 |
| Category | Agents & Providers |
| Checked | 2026-12-16 in [report.json](https://getbb.app/marketplace/v1/index/v1/report.json) (crawl of 2026-12-15, no warnings) |
| Listing | https://getbb.app/marketplace/claude-setup-token-usage |

## How a release reaches the marketplace

1. Publish a stable version using [tag-based releases](../AGENTS.md#tag-based-releases),
   a `vX.Y.Z` tag with a GitHub release. Add the repository topic `bb-plugin`.
2. The marketplace crawler reads the newest release, never the default branch:
   `package.json` (`bb`, `bbMarketplace`, `keywords`), `PLUGIN_OVERVIEW.md` and the
   screenshots. Anything that should change on the listing must be in a release.
3. The listing installs with the range `>=<first release>`, so every new release becomes
   available to users on the next crawl. There is no range to bump and no registry entry to edit.
4. After the next crawl, check this plugin's verdict in
   [report.json](https://getbb.app/marketplace/v1/index/v1/report.json). Look for the
   `github:ysskrishna/bb-plugin-claude-setup-token-usage` source with status `listed`, the new version, and no warnings.

## Before releasing

Run `npx --no-install bb plugin publish --check` in the repository. It runs the crawler's
checks locally and flags listing problems. Without a release tag it reports only
`no-release-tag`. Verify a fresh install from the public tag on a compatible BB version.

The listing screenshot is `docs/screenshots/marketplace-overview.png`. Capture it from a bb with the
built-in Provider usage plugin enabled and use real or demo percentages only, with no thread
content, machine names or account details. It must be at least 1200 px wide; see
`docs/screenshots/README.md` for where it came from.

## Listing metadata

The category is set in `package.json` as `bbMarketplace.category`
(`agents-and-providers`). Category IDs come from the registry's `marketplace.base.json`; an unknown key in
`bbMarketplace` is an error. The listing id is `claude-setup-token-usage`, the package name without a
scope and without a `bb-plugin-` prefix.
