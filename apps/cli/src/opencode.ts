export interface OpenCodePluginEntry {
  package: string;
  options?: { apiUrl: string };
}

/** Merge NEURON into V2 OpenCode config without disturbing other plugins/settings. */
export function withOpenCodePlugin(
  existing: unknown,
  packageName: string,
  apiUrl: string
): Record<string, unknown> {
  const config = normalize(existing);
  const plugins = config.plugins.filter((entry) => {
    const name = typeof entry === "string" ? entry : entry.package;
    return name !== packageName;
  });
  return {
    ...config,
    $schema: config.$schema ?? "https://opencode.ai/config.json",
    plugins: [...plugins, { package: packageName, options: { apiUrl } }]
  };
}

function normalize(existing: unknown): {
  $schema?: string;
  plugins: Array<string | OpenCodePluginEntry>;
  [key: string]: unknown;
} {
  if (existing === undefined || existing === null) return { plugins: [] };
  if (typeof existing !== "object" || Array.isArray(existing)) {
    throw new Error("OpenCode configuration is not an object");
  }
  const config = structuredClone(existing) as {
    $schema?: string;
    plugins?: Array<string | OpenCodePluginEntry>;
  };
  if (config.plugins === undefined) config.plugins = [];
  if (!Array.isArray(config.plugins)) throw new Error("OpenCode plugins must be an array");
  for (const entry of config.plugins) {
    if (typeof entry === "string") continue;
    if (typeof entry !== "object" || entry === null || typeof entry.package !== "string") {
      throw new Error("OpenCode plugin entry is invalid");
    }
  }
  return config as ReturnType<typeof normalize>;
}
