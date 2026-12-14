// The calls the plugin server makes to its host entry, which runs on the machine that holds the token.
import { defineRpcContract } from "@get-bb/plugin-sdk";
import { z } from "zod";

export const INSPECT = "inspect";
export const CHECK = "check";

export const hostContract = defineRpcContract({
  [INSPECT]: {
    input: z.object({}).strict(),
    output: z.object({ setupToken: z.boolean() }).strict(),
    experimental_retryable: true,
    experimental_description:
      "Whether this machine has a Claude setup token in its environment. Never reads the value out and never runs Claude.",
  },
  [CHECK]: {
    input: z.object({ timeoutMs: z.number().int().min(1000).max(120_000) }).strict(),
    output: z.discriminatedUnion("status", [
      z.object({ status: z.literal("ok"), stdout: z.string() }).strict(),
      z.object({ status: z.literal("no_setup_token") }).strict(),
      z.object({ status: z.literal("failed"), message: z.string() }).strict(),
    ]),
    experimental_description:
      "Runs one tiny Claude call with the machine's setup token and returns its stream-json output. Does nothing without a setup token.",
  },
});
