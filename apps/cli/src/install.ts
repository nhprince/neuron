export interface HookHandler {
  type: "command";
  command: string;
  timeout: number;
  statusMessage: string;
}

export interface HookMatcherGroup {
  matcher?: string;
  hooks: HookHandler[];
}

export interface HookConfig {
  description?: string;
  hooks: Record<string, HookMatcherGroup[]>;
  [key: string]: unknown;
}

export type HookAssistant = "codex" | "claude-code" | "opencode";
export type HookEvent = "user-prompt-submit" | "stop";

const EVENT_NAMES = {
  "user-prompt-submit": "UserPromptSubmit",
  stop: "Stop"
} as const;

export function hookCommand(command: string, assistant: HookAssistant, event: HookEvent): string {
  return `${command} hook --provider ${assistant} --event ${event}`;
}

/** Merge only NEURON handlers, preserving all unrelated user hooks and settings. */
export function withNeuronHooks(
  existing: unknown,
  assistant: HookAssistant,
  command: string
): HookConfig {
  const config = normalizeConfig(existing);
  for (const event of ["user-prompt-submit", "stop"] as const) {
    const eventName = EVENT_NAMES[event];
    const commandValue = hookCommand(command, assistant, event);
    const groups = config.hooks[eventName] ?? [];
    const preserved = groups
      .map((group) => ({
        ...group,
        hooks: group.hooks.filter((handler) => handler.command !== commandValue)
      }))
      .filter((group) => group.hooks.length > 0);
    config.hooks[eventName] = [
      ...preserved,
      {
        hooks: [
          {
            type: "command",
            command: commandValue,
            timeout: event === "user-prompt-submit" ? 20 : 10,
            statusMessage:
              event === "user-prompt-submit" ? "NEURON memory context" : "NEURON memory capture"
          }
        ]
      }
    ];
  }
  return config;
}

function normalizeConfig(existing: unknown): HookConfig {
  if (existing === undefined || existing === null) return { hooks: {} };
  if (typeof existing !== "object" || Array.isArray(existing)) {
    throw new Error("Existing hook configuration is not an object");
  }
  const config = structuredClone(existing) as HookConfig;
  if (config.hooks === undefined) config.hooks = {};
  if (config.hooks === null || typeof config.hooks !== "object" || Array.isArray(config.hooks)) {
    throw new Error("Existing hooks configuration is invalid");
  }
  for (const [event, groups] of Object.entries(config.hooks)) {
    if (!Array.isArray(groups)) throw new Error(`Hook group ${event} is invalid`);
    config.hooks[event] = groups.map((group) => {
      if (typeof group !== "object" || group === null || !Array.isArray(group.hooks)) {
        throw new Error(`Hook group ${event} is invalid`);
      }
      return group;
    });
  }
  return config;
}
