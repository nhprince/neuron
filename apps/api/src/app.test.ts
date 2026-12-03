import { describe, expect, it } from "vitest";
import { app } from "./app";

describe("NEURON API foundation", () => {
  it("returns a healthy status", async () => {
    const response = await app.request("/health");
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      ok: true,
      service: "neuron-api",
      version: "0.1.0"
    });
  });

  it("does not claim unfinished capabilities are available", async () => {
    const response = await app.request("/v1/capabilities");
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      phase: "foundation",
      capabilities: {
        memoryCapture: false,
        memoryRetrieval: false,
        encryptedSync: false,
        providerIntegrations: []
      }
    });
  });

  it("returns a consistent API not-found response", async () => {
    const response = await app.request("/does-not-exist");
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body).toMatchObject({
      error: {
        code: "NOT_FOUND"
      }
    });
  });
});
