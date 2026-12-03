import { app } from "./app.js";

/**
 * Cloudflare deployment adapter.
 *
 * Keep Cloudflare-specific bindings and integrations outside the Hono app.
 * The same app is also served by src/node.ts for portable Node deployments.
 */
export default {
  fetch: app.fetch
};
