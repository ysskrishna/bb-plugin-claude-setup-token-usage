// Runs the one tiny Claude call that carries the plan limits. Server only.
import { execFile } from "node:child_process";
import { access, mkdtemp, rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const CLAUDE_TIMEOUT_MS = 60_000;
const MAX_OUTPUT_BYTES = 4 * 1024 * 1024;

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
] as const;

/** `BB_CLAUDE_CODE_EXECUTABLE` is the executable bb itself uses; otherwise PATH, then the native installer's folder. */
async function resolveClaude(env: NodeJS.ProcessEnv): Promise<string> {
  const configured = env.BB_CLAUDE_CODE_EXECUTABLE?.trim();
  if (configured) return configured;
  const native = join(homedir(), ".local", "bin", "claude");
  const onPath = (env.PATH ?? "").split(":").filter(Boolean);
  for (const dir of onPath) {
    try {
      await access(join(dir, "claude"));
      return join(dir, "claude");
    } catch {}
  }
  return native;
}

/** Removes the token value from any text that could reach a log or the card. */
function scrub(text: string, env: NodeJS.ProcessEnv): string {
  const token = env.CLAUDE_CODE_OAUTH_TOKEN;
  return token ? text.replaceAll(token, "[token]") : text;
}

export async function runClaude(env: NodeJS.ProcessEnv = process.env): Promise<string> {
  const executable = await resolveClaude(env);
  const cwd = await mkdtemp(join(tmpdir(), "claude-usage-"));
  try {
    return await new Promise<string>((resolve, reject) => {
      execFile(
        executable,
        [...CLAUDE_ARGS],
        { cwd, env, timeout: CLAUDE_TIMEOUT_MS, maxBuffer: MAX_OUTPUT_BYTES, killSignal: "SIGKILL" },
        (error, stdout, stderr) => {
          // A rate-limit rejection exits non-zero but still prints the event, so output wins over the exit code.
          if (stdout.includes('"rate_limit_event"')) return resolve(stdout);
          if (error && "killed" in error && error.killed)
            return reject(new Error("Claude did not answer within 60 seconds."));
          const code = error && "code" in error ? error.code : null;
          if (code === "ENOENT") return reject(new Error("The claude command was not found."));
          const detail = scrub(stderr.trim().split("\n").at(-1) ?? "", env).slice(0, 200);
          reject(new Error(detail ? `Claude failed: ${detail}` : "Claude failed to answer."));
        },
      );
    });
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}
