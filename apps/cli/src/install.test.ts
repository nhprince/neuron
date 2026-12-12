import { describe, expect, it } from "vitest";
import { hookCommand, withNeuronHooks } from "./install.js";

describe("hook installation", () => {
  it("preserves unrelated hooks and installs each NEURON hook once", () => {
    const existing = {
      description: "User configuration",
      hooks: {
        UserPromptSubmit: [
          {
            hooks: [
              { type: "command", command: "custom-check", timeout: 2, statusMessage: "Custom" }
            ]
          }
        ],
        Stop: [
          {
            hooks: [
              {
                type: "command",
                command: hookCommand("neuron", "codex", "stop"),
                timeout: 1,
                statusMessage: "Old NEURON"
              }
            ]
          }
        ]
      }
    };

    const first = withNeuronHooks(existing, "codex", "neuron");
    const second = withNeuronHooks(first, "codex", "neuron");
    expect(second.description).toBe("User configuration");
    expect(second.hooks.UserPromptSubmit?.[0]?.hooks[0]?.command).toBe("custom-check");
    for (const event of ["UserPromptSubmit", "Stop"]) {
      const handlers = second.hooks[event]?.flatMap((group) => group.hooks) ?? [];
      expect(
        handlers.filter(
          (handler) =>
            handler.command ===
            hookCommand("neuron", "codex", event === "Stop" ? "stop" : "user-prompt-submit")
        )
      ).toHaveLength(1);
    }
    expect(existing.hooks.Stop).toHaveLength(1);
  });

  it("creates a new configuration without changing other assistant events", () => {
    const config = withNeuronHooks(undefined, "claude-code", "neuron");
    expect(config.hooks.UserPromptSubmit).toHaveLength(1);
    expect(config.hooks.Stop).toHaveLength(1);
    expect(config.hooks.PreToolUse).toBeUndefined();
  });

  it("rejects malformed existing configuration instead of overwriting it", () => {
    expect(() => withNeuronHooks({ hooks: null }, "codex", "neuron")).toThrow();
  });
});
