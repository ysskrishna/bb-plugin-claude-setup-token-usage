# Security policy

## Supported versions

Security fixes target the latest published stable release and `main`. Older
releases and unmerged branches are not maintained separately.

## Report a vulnerability

Use [GitHub's private vulnerability reporting](https://github.com/ysskrishna/bb-plugin-claude-setup-token-usage/security/advisories/new).
Include the affected version or commit, reproduction steps, and likely impact.
Do not post credentials, tokens, private conversations, or exploit details in public issues.

The maintainer will review the report and coordinate a fix and disclosure. There
is no guaranteed response time or bug bounty program.

## Plugin access

Claude Setup Token Usage runs one small Claude Code call (`claude -p`, Haiku model, one turn)
to read your 5-hour and weekly limits. It never reads, logs or stores your
`claude setup-token` token. The token stays in bb's write-only machine
environment, and the call that needs it runs in a plugin host entry on bb's primary machine,
only when the token is a setup token (`sk-ant-oat`) and no other login (Bedrock, Vertex,
Foundry, `ANTHROPIC_AUTH_TOKEN`, `ANTHROPIC_API_KEY`) takes precedence. The host entry
returns the call's output to the plugin and nothing else, and it removes the
token from any error text. The only data kept in plugin storage is the last reading: the limit
percentages, reset times, the time of the check and the last error message. The
plugin makes no network requests of its own; the Claude Code call talks to
Anthropic as it normally does.
