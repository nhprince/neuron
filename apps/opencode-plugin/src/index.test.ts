import { afterEach, describe, expect, it, vi } from "vitest";
import { createNeuronPlugin } from "./index.js";

type Hook = (event: never) => Promise<void> | void;

function fakeContext(options: {
  messages?: unknown[];
  idleEvents?: unknown[];
  fetchImpl: typeof fetch;
}) {
  const hooks = new Map<string, Hook>();
  const disposals = { value: 0 };
  const context = {
    options: {},
    location: {
      directory: "/workspace/neuron",
      project: { canonical: "/workspace/neuron" }
    },
    session: {
      hook: async (name: string, callback: Hook) => {
        hooks.set(name, callback);
        return {
          dispose: async () => {
            disposals.value += 1;
          }
        };
      },
      context: async () => options.messages ?? []
    },
    event: {
      subscribe: async function* () {
        for (const event of options.idleEvents ?? []) yield event;
      }
    }
  };
  return { context, hooks, disposals };
}

async function flush() {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("OpenCode NEURON plugin", () => {
  it("captures prompts and injects returned context before model dispatch", async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(
          JSON.stringify({ hookSpecificOutput: { additionalContext: "NEURON memory" } }),
          {
            status: 200
          }
        )
    );
    const fake = fakeContext({ fetchImpl });
    const plugin = createNeuronPlugin({
      apiUrl: "http://neuron.test",
      token: "nrn_conn_synthetic",
      fetchImpl
    });
    const cleanup = await plugin.setup(fake.context as never);

    await fake.hooks.get("prompt")?.({
      sessionID: "session-1",
      messageID: "user-message-1",
      prompt: { text: "Synthetic prompt" }
    } as never);
    const system: { type: string; text: string }[] = [];
    await fake.hooks.get("context")?.({ sessionID: "session-1", system } as never);

    expect(system).toEqual([{ type: "text", text: "NEURON memory" }]);
    const [url, request] = fetchImpl.mock.calls[0] as unknown as [string, { body: string }];
    expect(url).toBe("http://neuron.test/v1/hooks/opencode/user-prompt-submit");
    expect(request.body).toContain("Synthetic prompt");
    expect(request.body).toContain("user-message-1");

    fetchImpl.mockImplementationOnce(async () => new Response("{}", { status: 200 }));
    await fake.hooks.get("prompt")?.({
      sessionID: "session-1",
      messageID: "user-message-2",
      prompt: { text: "Prompt without context" }
    } as never);
    const nextSystem: unknown[] = [];
    await fake.hooks.get("context")?.({ sessionID: "session-1", system: nextSystem } as never);
    expect(nextSystem).toEqual([]);
    await cleanup?.();
    expect(fake.disposals.value).toBe(2);
  });

  it("captures a completed assistant response once per OpenCode message ID", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    const fake = fakeContext({
      fetchImpl,
      messages: [
        {
          type: "assistant",
          id: "assistant-1",
          content: [{ type: "text", text: "Synthetic assistant response" }]
        }
      ],
      idleEvents: [
        { type: "session.idle", data: { sessionID: "session-1" } },
        { type: "session.idle", data: { sessionID: "session-1" } }
      ]
    });
    const plugin = createNeuronPlugin({
      apiUrl: "http://neuron.test",
      token: "nrn_conn_synthetic",
      fetchImpl
    });
    const cleanup = await plugin.setup(fake.context as never);
    await flush();

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, request] = fetchImpl.mock.calls[0] as unknown as [string, { body: string }];
    expect(url).toBe("http://neuron.test/v1/hooks/opencode/stop");
    expect(request.body).toContain("Synthetic assistant response");
    expect(request.body).toContain("assistant-1");
    await cleanup?.();
  });

  it("fails open without logging prompt content or credentials", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error("NEURON unavailable");
    });
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const fake = fakeContext({ fetchImpl });
    const plugin = createNeuronPlugin({
      apiUrl: "http://neuron.test",
      token: "nrn_conn_synthetic",
      fetchImpl
    });
    const cleanup = await plugin.setup(fake.context as never);

    await expect(
      fake.hooks.get("prompt")?.({
        sessionID: "session-1",
        messageID: "user-message-1",
        prompt: { text: "Sensitive synthetic prompt" }
      } as never)
    ).resolves.toBeUndefined();
    const system: unknown[] = [];
    await fake.hooks.get("context")?.({ sessionID: "session-1", system } as never);
    expect(system).toEqual([]);
    expect(JSON.stringify(error.mock.calls)).not.toContain("Sensitive synthetic prompt");
    expect(JSON.stringify(error.mock.calls)).not.toContain("nrn_conn_synthetic");
    await cleanup?.();
  });
});
