// Claude Setup Token Usage: publishes plan limits for a `claude setup-token` login to the Provider usage card.
import { type BbPluginApi, experimental_PluginRpcRefusal as Refusal } from "@get-bb/plugin-sdk";
import { createCollector, EMPTY_READING, type Reading } from "./collector";
import { GET_RESOURCE, LIST_RESOURCES, usageContract } from "./contract";
import { CHECK, hostContract, INSPECT } from "./host-contract";
import { isClaudeTurn, PROVIDER_ID, RESOURCE_ID, RESOURCE_LABEL, refreshFailure, toUsage } from "./usage";

const READING_KEY = "reading";
const NEEDED_CACHE_MS = 60_000;
/** Inside the card's 45 second refresh wait, so a slow call fails here with a clear message. */
export const CHECK_TIMEOUT_MS = 30_000;
// Host calls get a little longer than the child's own timeout so the child's message wins.
const HOST_CALL_TIMEOUT_MS = CHECK_TIMEOUT_MS + 5_000;

export default async function plugin(bb: BbPluginApi): Promise<void> {
  const host = bb.hosts.experimental_client({ contract: hostContract });

  const primaryHostId = async (): Promise<string> => {
    const { primaryHostId: hostId } = await bb.sdk.system.config();
    if (!hostId) throw new Error("No machine to run Claude on.");
    return hostId;
  };

  /** The machine a finished thread ran on, so the check uses that machine's token. */
  const threadHostId = async (thread: { environmentId?: string | null }): Promise<string | null> => {
    if (!thread.environmentId) return null;
    try {
      return (await bb.sdk.environments.get({ environmentId: thread.environmentId })).hostId;
    } catch {
      return null;
    }
  };

  const setupTokenOn = async (hostId: string): Promise<boolean> => {
    try {
      return (await host.call(INSPECT, {}, { hostId })).setupToken;
    } catch (error) {
      bb.log.warn(`could not inspect machine: ${error instanceof Error ? error.message : "unknown error"}`);
      return false;
    }
  };

  /**
   * True when Claude Code's own usage source cannot read plan usage and the
   * machine holds a setup token, so this plugin has work to do. Without a setup
   * token (API key, Bedrock, Vertex) the answer is always no: nothing is called.
   */
  const neededCache = new Map<string, { value: boolean; at: number }>();
  const needed = async (hostId: string | null): Promise<boolean> => {
    const target = hostId ?? (await primaryHostId().catch(() => null));
    if (!target) return false;
    const cached = neededCache.get(target);
    if (cached && Date.now() - cached.at < NEEDED_CACHE_MS) return cached.value;
    let value = await setupTokenOn(target);
    if (value) {
      try {
        const limits = await bb.sdk.system.usageLimits({ providerId: PROVIDER_ID });
        value = limits[PROVIDER_ID]?.status !== "ok";
      } catch (error) {
        bb.log.warn(
          `could not read built-in Claude usage: ${error instanceof Error ? error.message : "unknown error"}`,
        );
      }
    }
    neededCache.set(target, { value, at: Date.now() });
    return value;
  };

  const runUsageCall = async (hostId: string | null): Promise<string> => {
    const result = await host.call(
      CHECK,
      { timeoutMs: CHECK_TIMEOUT_MS },
      { hostId: hostId ?? (await primaryHostId()), timeoutMs: HOST_CALL_TIMEOUT_MS },
    );
    if (result.status === "ok") return result.stdout;
    throw new Error(result.status === "failed" ? result.message : "No Claude setup token on this machine.");
  };

  const collector = createCollector({
    run: runUsageCall,
    load: async () => (await bb.storage.kv.get<Reading>(READING_KEY)) ?? EMPTY_READING,
    save: (reading) => bb.storage.kv.set(READING_KEY, reading),
    needed,
    now: () => Date.now(),
    log: (message) => bb.log.info(message),
  });

  const onThreadEnded = ({ thread }: { thread: { providerId?: string | null; environmentId?: string | null } }) => {
    if (!isClaudeTurn(thread)) return;
    // Never hold up the event: the check runs on its own.
    threadHostId(thread)
      .then((hostId) => collector.onTurnCompleted(hostId))
      .catch((error) =>
        bb.log.warn(`usage check crashed: ${error instanceof Error ? error.message : "unknown error"}`),
      );
  };
  bb.events.on("thread.idle", onThreadEnded);
  bb.events.on("thread.failed", onThreadEnded);

  const resourceScope = async () => {
    const hostId = await primaryHostId().catch(() => null);
    if (!hostId) return { kind: "shared" as const };
    const machine = await bb.sdk.hosts.get({ hostId });
    return { kind: "host" as const, hostId, hostName: machine.name };
  };

  bb.rpc.register(
    usageContract,
    {
      [LIST_RESOURCES]: async () => {
        if (!(await needed(null))) return { resources: [] };
        return {
          resources: [
            {
              accountKey: null,
              id: RESOURCE_ID,
              providerId: PROVIDER_ID,
              label: RESOURCE_LABEL,
              scope: await resourceScope(),
            },
          ],
        };
      },
      [GET_RESOURCE]: async ({ resourceId, refresh }) => {
        if (resourceId !== RESOURCE_ID) throw new Refusal({ code: "not_found", message: "Unknown usage resource." });
        // refresh:false is polled by the card on focus and on a timer, so it must never start Claude.
        const reading = refresh ? await collector.refresh() : await collector.read();
        const now = Date.now();
        const failure = refresh ? refreshFailure(reading, now) : null;
        if (failure) throw new Error(failure);
        return { accountKey: null, observedAt: reading.observedAt, usage: toUsage(reading, now) };
      },
    },
    {
      experimental_discoverable: true,
      experimental_description:
        "Claude plan limits (5-hour and weekly) for a Claude Code login that uses a setup token, which bb cannot read itself.",
    },
  );
}
