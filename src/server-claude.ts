// Runs the one tiny Claude call that carries the plan limits. Server only.
import { execFile } from "node:child_process";
import { access, mkdtemp, readFile, rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const CLAUDE_TIMEOUT_MS = 60_000;
const POLL_MS = 400;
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
];

/** `BB_CLAUDE_CODE_EXECUTABLE` is the executable bb itself uses; otherwise PATH, then the native installer's folder. */
async function resolveClaude(env: NodeJS.ProcessEnv): Promise<string> {
  const configured = env.BB_CLAUDE_CODE_EXECUTABLE?.trim();
  if (configured) return configured;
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

function failure(detail: string): Error {
  return new Error(detail ? `Claude failed: ${detail}` : "Claude failed to answer.");
}

/** Runs Claude as a child of the plugin host. Needs the token in the host's own environment. */
export async function runClaudeDirect(env: NodeJS.ProcessEnv = process.env): Promise<string> {
  const executable = await resolveClaude(env);
  const cwd = await mkdtemp(join(tmpdir(), "claude-usage-"));
  try {
    return await new Promise<string>((resolve, reject) => {
      const child = execFile(
        executable,
        CLAUDE_ARGS,
        { cwd, env, timeout: CLAUDE_TIMEOUT_MS, maxBuffer: MAX_OUTPUT_BYTES, killSignal: "SIGKILL" },
        (error, stdout, stderr) => {
          // A rate-limit rejection exits non-zero but still prints the event, so output wins over the exit code.
          if (stdout.includes('"rate_limit_event"')) return resolve(stdout);
          if (error && "killed" in error && error.killed)
            return reject(new Error("Claude did not answer within 60 seconds."));
          if (error && "code" in error && error.code === "ENOENT")
            return reject(new Error("The claude command was not found."));
          reject(failure(explainFailure(stdout, stderr, env)));
        },
      );
      child.stdin?.end();
    });
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}

/** The slice of `bb.sdk.terminals` this plugin needs. */
interface TerminalsApi {
  create(args: {
    cols: number;
    rows: number;
    scope: { kind: "host_path"; hostId: string; cwd: string | null };
    start: { mode: "argv"; argv: string[] };
    title: string;
  }): Promise<{ id: string }>;
  get(args: { terminalId: string }): Promise<{ status: string }>;
  close(args: { terminalId: string; mode: "force" | "if-clean" }): Promise<unknown>;
}

/**
 * Runs Claude in a short-lived bb terminal on the machine. bb gives machine
 * terminals the machine environment variables, including a setup token that is
 * stored write-only and that no plugin API can read. Output goes to files in a
 * private temp folder, so the token never appears in terminal output.
 */
export async function runClaudeOnHost(
  terminals: TerminalsApi,
  hostId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<string> {
  const executable = await resolveClaude(env);
  const dir = await mkdtemp(join(tmpdir(), "claude-usage-"));
  let terminalId: string | null = null;
  try {
    const script =
      'dir=$1; exe=$2; shift 2; cd "$dir" && exec "$exe" "$@" >"$dir/out.jsonl" 2>"$dir/err.txt" </dev/null';
    const session = await terminals.create({
      cols: 200,
      rows: 50,
      scope: { kind: "host_path", hostId, cwd: dir },
      start: { mode: "argv", argv: ["/bin/sh", "-c", script, "sh", dir, executable, ...CLAUDE_ARGS] },
      title: "Claude usage check",
    });
    terminalId = session.id;
    const deadline = Date.now() + CLAUDE_TIMEOUT_MS;
    while ((await terminals.get({ terminalId })).status !== "exited") {
      if (Date.now() > deadline) throw new Error("Claude did not answer within 60 seconds.");
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    }
    const stdout = await readFile(join(dir, "out.jsonl"), "utf8").catch(() => "");
    if (stdout.includes('"rate_limit_event"')) return stdout;
    const stderr = await readFile(join(dir, "err.txt"), "utf8").catch(() => "");
    throw failure(explainFailure(stdout, stderr, env));
  } finally {
    if (terminalId) await terminals.close({ terminalId, mode: "force" }).catch(() => {});
    await rm(dir, { recursive: true, force: true });
  }
}
