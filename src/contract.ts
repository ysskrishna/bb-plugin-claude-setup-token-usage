// The `provider-usage.v1` contract that bb's Provider usage card discovers and calls.
import { defineRpcContract } from "@get-bb/plugin-sdk";
import { z } from "zod";

const accountKey = z.string().min(1).nullable().default(null);

const windowSchema = z.object({
  kind: z.enum(["five-hour", "daily", "weekly", "custom"]).default("custom"),
  id: z.string().min(1),
  label: z.string().min(1),
  usedPercent: z.number().nonnegative(),
  resetsAt: z.string().nullable(),
  model: z.string().nullable(),
  cost: z.object({ usedUsdCents: z.number().nonnegative(), limitUsdCents: z.number().positive() }).nullable(),
});

const account = { plan: z.null().default(null), accountEmail: z.string().nullable(), planLabel: z.string().nullable() };

const usageSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("ok"), ...account, windows: z.array(windowSchema) }),
  z.object({ status: z.literal("error"), ...account, message: z.string() }),
]);

const resourceSchema = z.object({
  accountKey,
  id: z.string().min(1),
  providerId: z.string().min(1),
  label: z.string().min(1),
  scope: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("shared") }),
    z.object({ kind: z.literal("host"), hostId: z.string().min(1), hostName: z.string().min(1) }),
  ]),
});

export const LIST_RESOURCES = "provider-usage.v1.listResources";
export const GET_RESOURCE = "provider-usage.v1.getResource";

export const usageContract = defineRpcContract({
  [LIST_RESOURCES]: {
    input: z.object({}),
    output: z.object({ label: z.string().min(1).optional(), resources: z.array(resourceSchema) }),
    experimental_description:
      "Cheap inventory of the usage resources this plugin owns. Reads local metadata only and never runs Claude.",
  },
  [GET_RESOURCE]: {
    input: z.object({ resourceId: z.string().min(1), refresh: z.boolean() }),
    output: z.object({
      accountKey,
      observedAt: z.number().int().nonnegative().nullable(),
      usage: usageSchema,
    }),
    experimental_description:
      "Returns the saved Claude usage reading. With refresh true, runs one small Claude call first, at most every 30 seconds.",
  },
});
