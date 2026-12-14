#!/usr/bin/env node
import { runHook } from "./hook.js";
import type { HookAssistant, HookEvent } from "./install.js";
import { runSetup } from "./setup.js";

async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (command === "setup") {
    await runSetup(args);
    return;
  }
  if (command === "hook") {
    const provider = optionValue(args, "--provider");
    const event = optionValue(args, "--event");
    if (!isAssistant(provider) || !isEvent(event)) {
      throw new Error(
        "hook requires --provider codex|claude-code|opencode and --event user-prompt-submit|stop"
      );
    }
    await runHook({ provider, event });
    return;
  }
  printUsage();
}

function optionValue(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

function isAssistant(value: string | undefined): value is HookAssistant {
  return value === "codex" || value === "claude-code" || value === "opencode";
}

function isEvent(value: string | undefined): value is HookEvent {
  return value === "user-prompt-submit" || value === "stop";
}

function printUsage() {
  console.info(`NEURON CLI

Usage:
  neuron setup [--provider all|codex|claude-code|opencode] [--sign-up] [--api-url URL]
  neuron hook --provider codex|claude-code|opencode --event user-prompt-submit|stop

Setup uses NEURON_EMAIL and NEURON_PASSWORD when present; otherwise it prompts.
NEURON_API_URL and NEURON_HOOK_COMMAND can override the API and hook command.
Credentials are stored only in ~/.neuron/credentials.json with owner-only permissions.`);
}

main().catch((error) => {
  console.error(`NEURON setup failed: ${error instanceof Error ? error.message : "Unknown error"}`);
  process.exitCode = 1;
});
