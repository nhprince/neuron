# NEURON CLI

The CLI provides guided connector setup and the lifecycle-hook runner for Codex and Claude Code.

## Current capabilities

- Interactive email/password sign-in or first-account sign-up through Better Auth.
- Connector registration with both `capture:write` and `context:read` scopes.
- Idempotent installation of `UserPromptSubmit` and `Stop` hooks for Codex and Claude Code.
- Non-destructive OpenCode V2 plugin installation with `prompt`, `context`, and `session.idle` integration.
- Preservation of unrelated existing hook configuration.
- Credential storage only in `~/.neuron/credentials.json` with mode `0600` on supporting platforms.
- No credentials in project hook files.
- Fail-open assistant behavior on network, authentication, timeout, or configuration failures.
- No prompt, response, credential, or response-body logging.

OAuth device authorization, social sign-in, automatic assistant detection, plugin-marketplace distribution, and live branded-client verification are still pending.

## OpenCode

Use `--provider opencode` to register the plugin and merge it into the V2 configuration at `$XDG_CONFIG_HOME/opencode/opencode.json` or `~/.config/opencode/opencode.json`. Unrelated settings and plugins are preserved. OpenCode watches configuration changes, so use `/reload` only if you want to force a reload; no restart is required.

The development setup resolves `apps/opencode-plugin` automatically. Override it with `NEURON_OPENCODE_PLUGIN_PATH`. OpenCode's plugin reads the shared credential file and supports `NEURON_API_URL` and `NEURON_TOKEN`.

Using `--provider all` configures Codex, Claude Code, and OpenCode.

## Development usage

Build the CLI:

```bash
pnpm --filter @neuron/cli build
```

Create the initial account and configure both assistants:

```bash
node apps/cli/dist/index.js setup --sign-up --api-url http://localhost:8787
```

Configure one assistant or sign into an existing account:

```bash
node apps/cli/dist/index.js setup --provider codex --api-url http://localhost:8787
node apps/cli/dist/index.js setup --provider claude-code --api-url http://localhost:8787
```

The CLI prompts for email/password without storing the password. `NEURON_EMAIL` and `NEURON_PASSWORD` may be used for automation, but environment variables must be protected and cleared afterward.

By default, installed hooks use `neuron` from `PATH`. For a local development build, set `NEURON_HOOK_COMMAND` to the absolute Node entry point before setup, for example:

```text
node D:\Workspace\neuron\apps\cli\dist\index.js
```

After package publication, the intended user-facing entry point is:

```bash
npx @neuron/cli setup
```

The package is not currently published, so that command is a target rather than a claim of current npm availability.

## Hook runner

The installed configuration invokes:

```bash
neuron hook --provider codex --event user-prompt-submit
neuron hook --provider codex --event stop
neuron hook --provider claude-code --event user-prompt-submit
neuron hook --provider claude-code --event stop
neuron hook --provider opencode --event user-prompt-submit
neuron hook --provider opencode --event stop
```

The runner reads the official hook JSON from stdin, forwards it with the scoped connector credential, and returns the official response unchanged. Prompt requests have a 20-second timeout; stop requests have a 10-second timeout. Failures return `{}` so the assistant can continue without NEURON context.

Restart Codex or Claude Code after installation so it reloads its hook configuration. Review/trust newly installed hooks when the assistant prompts you.
