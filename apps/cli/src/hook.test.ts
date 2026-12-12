import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveCredentials } from "./config.js";
import { runHook } from "./hook.js";

function output() {
  let value = "";
  return {
    write: vi.fn((chunk: string) => {
      value += chunk;
      return true;
    }),
    value: () => value
  };
}

describe("CLI hook runner", () => {
  let directory: string;
  let credentialsPath: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), "neuron-cli-test-"));
    credentialsPath = join(directory, "credentials.json");
    await saveCredentials(
      {
        version: 1,
        connections: {
          codex: {
            apiUrl: "http://neuron.test",
            connectorId: "connector-1",
            secret: "nrn_conn_synthetic",
            installationId: "installation-1"
          }
        }
      },
      credentialsPath
    );
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it("forwards the official payload and response with the scoped credential", async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(JSON.stringify({ hookSpecificOutput: { additionalContext: "memory" } }), {
          status: 200
        })
    );
    const stdout = output();
    const stderr = output();
    const input = JSON.stringify({ hook_event_name: "UserPromptSubmit", prompt: "Synthetic" });

    await runHook({
      provider: "codex",
      event: "user-prompt-submit",
      input,
      credentialsPath,
      fetchImpl,
      stdout,
      stderr
    });

    expect(fetchImpl).toHaveBeenCalledWith(
      "http://neuron.test/v1/hooks/codex/user-prompt-submit",
      expect.objectContaining({
        method: "POST",
        body: input,
        headers: expect.objectContaining({ authorization: "Bearer nrn_conn_synthetic" })
      })
    );
    expect(stdout.value()).toContain("additionalContext");
    expect(stderr.value()).toBe("");
  });

  it("fails open without exposing secrets or response bodies", async () => {
    const fetchImpl = vi.fn(async () => new Response("sensitive response", { status: 401 }));
    const stdout = output();
    const stderr = output();

    await runHook({
      provider: "codex",
      event: "user-prompt-submit",
      input: JSON.stringify({ hook_event_name: "UserPromptSubmit", prompt: "Secret prompt" }),
      credentialsPath,
      fetchImpl,
      stdout,
      stderr
    });

    expect(stdout.value()).toBe("{}");
    expect(stderr.value()).not.toContain("Secret prompt");
    expect(stderr.value()).not.toContain("nrn_conn_synthetic");
    expect(stderr.value()).not.toContain("sensitive response");
  });
});
