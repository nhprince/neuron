import { afterEach, describe, expect, it, vi } from "vitest";
import { cloudFetch } from "./cloud.js";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("cloudFetch", () => {
  it("uses session credentials and parses cloud JSON", async () => {
    const fetchMock = vi.fn(async () => Response.json({ schemaVersion: 1, ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await cloudFetch<{ ok: boolean }>("/v1/example");
    expect(result.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith("/v1/example", { credentials: "include" });
  });

  it("redirects unauthenticated users to sign-in", async () => {
    const assign = vi.fn();
    vi.stubGlobal("window", { location: { search: "?next=cloud", assign } });
    vi.stubGlobal("fetch", async () => new Response(null, { status: 401 }));
    await expect(cloudFetch("/v1/example")).rejects.toThrow("Authentication required");
    expect(assign).toHaveBeenCalledWith("/sign-in?next=cloud");
  });
});
