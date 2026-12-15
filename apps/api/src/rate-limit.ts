import type { MiddlewareHandler } from "hono";

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

export interface RateLimiter {
  consume(key: string, limit: number, windowMs: number, now?: Date): RateLimitResult;
}

/** Small in-memory limiter for the single-process personal deployment. */
export class InMemoryRateLimiter implements RateLimiter {
  private readonly windows = new Map<string, { count: number; resetAt: number }>();
  private readonly cleanupTimer: NodeJS.Timeout;

  constructor() {
    this.cleanupTimer = setInterval(() => {
      const now = Date.now();
      for (const [key, value] of this.windows) {
        if (value.resetAt <= now) this.windows.delete(key);
      }
    }, 60_000);
    this.cleanupTimer.unref();
  }

  consume(key: string, limit: number, windowMs: number, now = new Date()): RateLimitResult {
    const timestamp = now.getTime();
    const current = this.windows.get(key);
    if (!current || current.resetAt <= timestamp) {
      this.windows.set(key, { count: 1, resetAt: timestamp + windowMs });
      return { allowed: true, retryAfterSeconds: 0 };
    }
    if (current.count >= limit) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - timestamp) / 1000))
      };
    }
    current.count += 1;
    return { allowed: true, retryAfterSeconds: 0 };
  }

  close(): void {
    clearInterval(this.cleanupTimer);
    this.windows.clear();
  }
}

export interface RateLimitRule {
  bucket: string;
  limit: number;
  windowMs: number;
}

export function rateLimit(
  rule: RateLimitRule,
  limiter: RateLimiter,
  trustProxy = false
): MiddlewareHandler {
  return async (context, next) => {
    const ip = trustProxy
      ? context.req.header("x-forwarded-for")?.split(",")[0]?.trim() || "unknown"
      : "local";
    const result = limiter.consume(`${rule.bucket}:${ip}`, rule.limit, rule.windowMs);
    if (!result.allowed) {
      context.header("Retry-After", String(result.retryAfterSeconds));
      return context.json(
        {
          error: {
            code: "RATE_LIMITED",
            message: "Too many requests. Try again later."
          }
        },
        429
      );
    }
    await next();
  };
}
