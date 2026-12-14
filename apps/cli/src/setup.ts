import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import {
  claudeSettingsPath,
  codexHooksPath,
  loadCredentials,
  opencodeConfigPath,
  readJsonFile,
  saveCredentials,
  writeJsonFileAtomic
} from "./config.js";
import { withNeuronHooks, type HookAssistant } from "./install.js";
import { withOpenCodePlugin } from "./opencode.js";

interface SetupOptions {
  apiUrl: string;
  provider: "all" | HookAssistant;
  signUp: boolean;
  email?: string;
  hookCommand: string;
}

export async function runSetup(args: string[]): Promise<void> {
  const options = parseOptions(args);
  const email = options.email ?? process.env.NEURON_EMAIL ?? (await question("Email: "));
  const password = process.env.NEURON_PASSWORD ?? (await secretQuestion("Password: "));
  const name = process.env.NEURON_NAME ?? "NEURON Owner";
  const cookie = await authenticate(options, email, password, name);
  const providers: HookAssistant[] =
    options.provider === "all" ? ["codex", "claude-code", "opencode"] : [options.provider];
  const credentials = await loadCredentials();
  const openCodePackage =
    process.env.NEURON_OPENCODE_PLUGIN_PATH ??
    fileURLToPath(new URL("../../opencode-plugin", import.meta.url));

  for (const provider of providers) {
    const previous = credentials.connections[provider];
    const installationId = previous?.installationId ?? `installation-${randomUUID()}`;
    const registration = await registerConnector(options.apiUrl, cookie, provider, installationId);
    credentials.connections[provider] = {
      apiUrl: options.apiUrl,
      connectorId: registration.connectorId,
      secret: registration.secret,
      installationId
    };
    await saveCredentials(credentials);

    if (provider === "opencode") {
      const path = opencodeConfigPath();
      const existing = await readJsonFile(path);
      await writeJsonFileAtomic(
        path,
        withOpenCodePlugin(existing, openCodePackage, options.apiUrl)
      );
      console.info(
        "Configured OpenCode. Its watched config will load NEURON; use /reload if needed."
      );
    } else {
      const path = provider === "codex" ? codexHooksPath() : claudeSettingsPath();
      const existing = await readJsonFile(path);
      await writeJsonFileAtomic(path, withNeuronHooks(existing, provider, options.hookCommand));
      console.info(`Configured ${provider}. Restart the assistant to load NEURON hooks.`);
    }
  }
}

function parseOptions(args: string[]): SetupOptions {
  const options: SetupOptions = {
    apiUrl: process.env.NEURON_API_URL ?? "http://localhost:8787",
    provider: "all",
    signUp: false,
    hookCommand: process.env.NEURON_HOOK_COMMAND ?? "neuron"
  };
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--sign-up") {
      options.signUp = true;
    } else if (arg === "--api-url") {
      options.apiUrl = requiredValue(args[++index], arg).replace(/\/+$/, "");
    } else if (arg === "--provider") {
      const provider = requiredValue(args[++index], arg);
      if (
        provider !== "all" &&
        provider !== "codex" &&
        provider !== "claude-code" &&
        provider !== "opencode"
      ) {
        throw new Error("--provider must be all, codex, claude-code, or opencode");
      }
      options.provider = provider;
    } else if (arg === "--email") {
      options.email = requiredValue(args[++index], arg);
    } else if (arg === "--hook-command") {
      options.hookCommand = requiredValue(args[++index], arg);
    } else {
      throw new Error(`Unknown setup option: ${arg}`);
    }
  }
  return options;
}

function requiredValue(value: string | undefined, option: string): string {
  if (!value) throw new Error(`${option} requires a value`);
  return value;
}

async function authenticate(
  options: SetupOptions,
  email: string,
  password: string,
  name: string
): Promise<string> {
  const path = options.signUp ? "/api/auth/sign-up/email" : "/api/auth/sign-in/email";
  const response = await fetch(`${options.apiUrl}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(options.signUp ? { name, email, password } : { email, password })
  });
  if (!response.ok) throw new Error(`NEURON authentication failed (${response.status})`);
  const cookie = response.headers.get("set-cookie")?.split(";")[0];
  if (!cookie) throw new Error("NEURON authentication did not return a session");
  return cookie;
}

async function registerConnector(
  apiUrl: string,
  cookie: string,
  provider: HookAssistant,
  installationId: string
): Promise<{ connectorId: string; secret: string }> {
  const response = await fetch(`${apiUrl}/v1/connectors`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({
      providerId: provider,
      surface: provider === "opencode" ? "plugin" : "cli",
      installationId,
      adapterVersion: "0.1.0",
      scopes: ["capture:write", "context:read"]
    })
  });
  if (!response.ok) throw new Error(`Connector registration failed (${response.status})`);
  const body = (await response.json()) as {
    connector: { id: string };
    credential: { secret: string };
  };
  return { connectorId: body.connector.id, secret: body.credential.secret };
}

async function question(prompt: string): Promise<string> {
  const readline = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await readline.question(prompt)).trim();
  } finally {
    readline.close();
  }
}

async function secretQuestion(prompt: string): Promise<string> {
  if (!process.stdin.isTTY || !process.stdin.setRawMode) return question(prompt);
  const stdin = process.stdin;
  const stdout = process.stdout;
  stdout.write(prompt);
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding("utf8");
  return new Promise((resolve, reject) => {
    let value = "";
    const onData = (chunk: string) => {
      for (const character of chunk) {
        if (character === "\u0003") {
          cleanup();
          reject(new Error("Setup cancelled"));
          return;
        }
        if (character === "\r" || character === "\n") {
          cleanup();
          stdout.write("\n");
          resolve(value);
          return;
        }
        if (character === "\u007f") {
          value = value.slice(0, -1);
        } else {
          value += character;
        }
      }
    };
    const cleanup = () => {
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
    };
    stdin.on("data", onData);
  });
}
