# NEURON OpenCode Plugin

Integrates NEURON's cloud memory with OpenCode V2 through the official `@opencode/plugin` API. The tested SDK version is **2.5.1**.

## Behavior

- `session.hook("prompt")` captures the submitted user prompt and requests relevant cloud context.
- `session.hook("context")` appends that context to outgoing model instructions without changing persisted user input.
- `session.idle` reads the completed OpenCode session and captures the final assistant text.
- Assistant responses are deduplicated by OpenCode message ID and marked captured only after cloud acknowledgement.
- Prompt/context/network failures fail open so OpenCode can continue without NEURON.
- No prompt, response, credential, or response-body logging.

The plugin does not parse provider-specific streaming responses or edit OpenCode transcripts.

## Configuration

The recommended setup is through the NEURON CLI:

```bash
node apps/cli/dist/index.js setup --provider opencode --api-url http://localhost:8787
```

Setup registers the connector and merges this package into OpenCode's V2 config while preserving unrelated settings/plugins. OpenCode watches configuration changes; use `/reload` if you want to force a reload. A restart is not required by the V2 configuration system.

For a local monorepo build, setup resolves the package path to `apps/opencode-plugin`. Set `NEURON_OPENCODE_PLUGIN_PATH` to override it.

The plugin reads the OpenCode connection from `~/.neuron/credentials.json`. It also supports:

- `NEURON_API_URL`
- `NEURON_TOKEN`

or an `apiUrl` plugin option combined with the token environment variable. Do not put connector secrets in `opencode.json`, project files, or committed configuration.

Example V2 entry without a token:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [
    {
      "package": "/absolute/path/to/apps/opencode-plugin",
      "options": { "apiUrl": "http://localhost:8787" }
    }
  ]
}
```

## Verification

`src/index.test.ts` uses a fake OpenCode context to verify prompt capture, context injection, idle-response deduplication, and fail-open behavior. `apps/api/src/coding-hooks.test.ts` verifies the OpenCode cloud hook route, and `apps/cli/src/opencode.test.ts` verifies non-destructive V2 configuration installation.

Live verification inside the actual OpenCode application remains a separate release check. This package is not yet published to npm.
