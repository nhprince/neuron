import { chmod, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export interface StoredConnection {
  apiUrl: string;
  connectorId: string;
  secret: string;
  installationId: string;
}

export interface NeuronCredentials {
  version: 1;
  connections: Record<string, StoredConnection>;
}

export const defaultCredentialsPath = () => join(homedir(), ".neuron", "credentials.json");
export const codexHooksPath = () => join(homedir(), ".codex", "hooks.json");
export const claudeSettingsPath = () => join(homedir(), ".claude", "settings.json");
export const opencodeConfigPath = () =>
  join(process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config"), "opencode", "opencode.json");

export async function readJsonFile(path: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw new Error("A NEURON configuration file could not be read");
  }
}

export async function writeJsonFileAtomic(
  path: string,
  value: unknown,
  secret = false
): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.${process.pid}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, {
    encoding: "utf8",
    mode: secret ? 0o600 : 0o644
  });
  await rename(temporary, path);
  if (secret) await chmod(path, 0o600);
}

export async function loadCredentials(path = defaultCredentialsPath()): Promise<NeuronCredentials> {
  const value = await readJsonFile(path);
  if (value === undefined) return { version: 1, connections: {} };
  if (typeof value !== "object" || value === null || !("connections" in value)) {
    throw new Error("NEURON credentials are malformed");
  }
  return value as NeuronCredentials;
}

export async function saveCredentials(
  credentials: NeuronCredentials,
  path = defaultCredentialsPath()
): Promise<void> {
  await writeJsonFileAtomic(path, credentials, true);
}
