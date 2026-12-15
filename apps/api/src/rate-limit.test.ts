import { Hono } from "hono";
import { afterEach, describe, expect, it } from "vitest";
import { InMemoryRateLimiter, rateLimit } from "./rate-limit.js";

const limiter = new InMemoryRateLimiter();
afterEach(() => limiter.close());

describe("InMemoryRateLimiter", () => {
  it("rejects requests over the limit with Retry-After", async () => {
    const app = new Hono();
    app.use("/limited", rateLimit({ bucket: "test", limit: 2, windowMs: 60_000 }, limiter));
    app.get("/limited", (context) => context.json({ ok: true }));

    expect((await app.request("/limited")).status).toBe(200);
    expect((await app.request("/limited")).status).toBe(200);
    const rejected = await app.request("/limited");
    expect(rejected.status).toBe(429);
    expect(Number(rejected.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  it("allows a new window after the previous one expires", () => {
    let now = new Date("2026-12-15T12:00:00.000Z");
    expect(limiter.consume("window", 1, 1000, now).allowed).toBe(true);
    expect(limiter.consume("window", 1, 1000, now).allowed).toBe(false);
    now = new Date(now.getTime() + 1001);
    expect(limiter.consume("window", 1, 1000, now).allowed).toBe(true);
  });

  it("uses forwarded IPs only when proxy trust is enabled", async () => {
    const app = new Hono();
    app.use("/limited", rateLimit({ bucket: "proxy", limit: 1, windowMs: 60_000 }, limiter, true));
    app.get("/limited", (context) => context.json({ ok: true }));

    const first = await app.request("/limited", { headers: { "x-forwarded-for": "203.0.113.1" } });
    expect(first.status).toBe(200);
    const second = await app.request("/limited", { headers: { "x-forwarded-for": "203.0.113.2" } });
    expect(second.status).toBe(200);
    const repeated = await app.request("/limited", {
      headers: { "x-forwarded-for": "203.0.113.1" }
    });
    expect(repeated.status).toBe(429);
  });
});
