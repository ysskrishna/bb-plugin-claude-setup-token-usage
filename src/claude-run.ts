// Runs the one tiny Claude call that carries the plan limits. Runs in the host entry, on the machine with the token.
import { execFile } from "node:child_process";
import { access, mkdtemp, rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const MAX_OUTPUT_BYTES = 4 * 1024 * 1024;
/** Claude setup tokens (`claude setup-token`) start with this. API keys and cloud logins do not. */
const SETUP_TOKEN_PREFIX = "sk-ant-oat";

/**
 * No MCP servers, no slash commands or skills, no user or project settings
 * (hooks, plugins, memory), and nothing saved to disk. `--bare` would also skip
 * hooks, but it ignores the setup token, so it cannot be used.
 */
const CLAUDE_ARGS = [
  "-p",
  "Reply OK",
  "--model",
  "haiku",
  "--output-format",
  "stream-json",
  "--verbose",
  "--max-turns",
  "1",
  "--strict-mcp-config",
  "--disable-slash-commands",
  "--no-session-persistence",
  "--setting-sources",
  "local",
];

/**
 * Claude Code picks these ahead of the setup token, so with any of them set the
 * call would be billed to that account or API key instead of reading plan limits.
 */
const OVERRIDING_AUTH = [
  "CLAUDE_CODE_USE_BEDROCK",
  "CLAUDE_CODE_USE_VERTEX",
  "CLAUDE_CODE_USE_FOUNDRY",
  "ANTHROPIC_AUTH_TOKEN",
  "ANTHROPIC_API_KEY",
] as const;

/** True only when a setup token is what Claude Code will use, so no other login can run up a paid call. */
export function hasSetupToken(env: NodeJS.ProcessEnv): boolean {
  if (OVERRIDING_AUTH.some((name) => Boolean(env[name]))) return false;
  return Boolean(env.CLAUDE_CODE_OAUTH_TOKEN?.startsWith(SETUP_TOKEN_PREFIX));
}

/** `claude` on the host's PATH, then the native installer's folder. */
async function resolveClaude(env: NodeJS.ProcessEnv): Promise<string> {
  for (const dir of (env.PATH ?? "").split(":").filter(Boolean)) {
    try {
      await access(join(dir, "claude"));
      return join(dir, "claude");
    } catch {}
  }
  return join(homedir(), ".local", "bin", "claude");
}

/** Removes the token value from any text that could reach a log or the card. */
function scrub(text: string, env: NodeJS.ProcessEnv): string {
  const token = env.CLAUDE_CODE_OAUTH_TOKEN;
  return token ? text.replaceAll(token, "[token]") : text;
}

/** The most useful short reason Claude gave for failing, from its result line or stderr. */
function explainFailure(stdout: string, stderr: string, env: NodeJS.ProcessEnv): string {
  for (const line of stdout.split("\n").reverse()) {
    if (!line.includes('"result"')) continue;
    try {
      const parsed = JSON.parse(line) as { type?: string; is_error?: boolean; result?: unknown };
      if (parsed.type === "result" && parsed.is_error && typeof parsed.result === "string") {
        return scrub(parsed.result, env).slice(0, 200);
      }
    } catch {}
  }
  const lines = stderr.split("\n").filter((line) => line.trim() && !line.startsWith("Warning: no stdin"));
  return scrub(lines.at(-1) ?? "", env).slice(0, 200);
}

type CheckResult =
  { status: "ok"; stdout: string } | { status: "no_setup_token" } | { status: "failed"; message: string };

/** Runs Claude through `execFile` with a real timeout; the child is killed when it is hit. */
function execClaude(executable: string, cwd: string, env: NodeJS.ProcessEnv, timeoutMs: number): Promise<CheckResult> {
  return new Promise((resolve) => {
    const child = execFile(
      executable,
      CLAUDE_ARGS,
      { cwd, env, timeout: timeoutMs, maxBuffer: MAX_OUTPUT_BYTES, killSignal: "SIGKILL" },
      (error, stdout, stderr) => {
        // A rate-limit rejection exits non-zero but still prints the event, so output wins over the exit code.
        if (stdout.includes('"rate_limit_event"')) return resolve({ status: "ok", stdout });
        if (error && "killed" in error && error.killed) {
          return resolve({
            status: "failed",
            message: `Claude did not answer within ${Math.round(timeoutMs / 1000)} seconds.`,
          });
        }
        if (error && "code" in error && error.code === "ENOENT") {
          return resolve({ status: "failed", message: "The claude command was not found." });
        }
        const detail = explainFailure(stdout, stderr, env);
        resolve({ status: "failed", message: detail ? `Claude failed: ${detail}` : "Claude failed to answer." });
      },
    );
    child.stdin?.end();
  });
}

/**
 * Makes the call only when the environment holds a setup token. `run` is
 * injectable so the no-call guarantee can be tested without Claude.
 */
export async function checkUsage(
  env: NodeJS.ProcessEnv,
  timeoutMs: number,
  run: typeof execClaude = execClaude,
): Promise<CheckResult> {
  if (!hasSetupToken(env)) return { status: "no_setup_token" };
  const cwd = await mkdtemp(join(tmpdir(), "claude-usage-"));
  try {
    return await run(await resolveClaude(env), cwd, env, timeoutMs);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}
