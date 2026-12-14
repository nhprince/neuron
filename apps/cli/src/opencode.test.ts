import { describe, expect, it } from "vitest";
import { withOpenCodePlugin } from "./opencode.js";

describe("OpenCode plugin installation", () => {
  it("preserves V2 settings and other plugins while replacing only NEURON", () => {
    const existing = {
      $schema: "https://opencode.ai/config.json",
      model: "openai/synthetic",
      plugins: [
        "opencode-example-plugin",
        { package: "@neuron/opencode-plugin", options: { apiUrl: "http://old" } }
      ]
    };
    const result = withOpenCodePlugin(existing, "@neuron/opencode-plugin", "http://neuron.test");

    expect(result.$schema).toBe("https://opencode.ai/config.json");
    expect(result.model).toBe("openai/synthetic");
    expect(result.plugins).toEqual([
      "opencode-example-plugin",
      { package: "@neuron/opencode-plugin", options: { apiUrl: "http://neuron.test" } }
    ]);
    expect(existing.plugins[1]).toEqual({
      package: "@neuron/opencode-plugin",
      options: { apiUrl: "http://old" }
    });
  });

  it("creates a V2 config when none exists", () => {
    const result = withOpenCodePlugin(
      undefined,
      "/workspace/apps/opencode-plugin",
      "http://neuron.test"
    );
    expect(result.$schema).toBe("https://opencode.ai/config.json");
    expect(result.plugins).toEqual([
      {
        package: "/workspace/apps/opencode-plugin",
        options: { apiUrl: "http://neuron.test" }
      }
    ]);
  });

  it("rejects malformed plugin entries instead of overwriting them", () => {
    expect(() =>
      withOpenCodePlugin(
        { plugins: [{ options: {} }] },
        "@neuron/opencode-plugin",
        "http://neuron.test"
      )
    ).toThrow();
  });
});
