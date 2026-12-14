import { afterEach, describe, expect, it, vi } from "vitest";
import { readOAuthRedirect, redirectDisplay } from "./oauth.js";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("OAuth browser helpers", () => {
  it("reads redirects from headers", async () => {
    const response = new Response("{}", {
      headers: { location: "http://localhost:9999/callback?code=synthetic" }
    });
    expect(await readOAuthRedirect(response)).toBe("http://localhost:9999/callback?code=synthetic");
  });

  it("reads redirects from JSON responses", async () => {
    const response = Response.json({ url: "custom-app:/callback?code=synthetic" });
    expect(await readOAuthRedirect(response)).toBe("custom-app:/callback?code=synthetic");
  });

  it("formats HTTP and custom-scheme destinations for display", () => {
    vi.stubGlobal("window", { location: { origin: "http://localhost:5173" } });
    expect(redirectDisplay("http://localhost:9999/callback")).toBe("localhost:9999");
    expect(redirectDisplay("custom-app:/callback")).toBe("custom-app:/callback");
  });
});
