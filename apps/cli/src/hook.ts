import { loadCredentials } from "./config.js";
import type { HookAssistant, HookEvent } from "./install.js";

export interface HookRunOptions {
  provider: HookAssistant;
  event: HookEvent;
  input?: string;
  credentialsPath?: string;
  fetchImpl?: typeof fetch;
  stdout?: Pick<NodeJS.WriteStream, "write">;
  stderr?: Pick<NodeJS.WriteStream, "write">;
}

export async function runHook(options: HookRunOptions): Promise<void> {
  const stdout = options.stdout ?? process.stdout;
  const stderr = options.stderr ?? process.stderr;
  try {
    const input = options.input ?? (await readStdin());
    JSON.parse(input);
    const credentials = await loadCredentials(options.credentialsPath);
    const connection = credentials.connections[options.provider];
    if (!connection) throw new Error("NEURON connector is not configured");

    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      options.event === "user-prompt-submit" ? 20_000 : 10_000
    );
    try {
      const fetchImpl = options.fetchImpl ?? fetch;
      const response = await fetchImpl(
        `${connection.apiUrl.replace(/\/+$/, "")}/v1/hooks/${options.provider}/${options.event}`,
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${connection.secret}`
          },
          body: input,
          signal: controller.signal
        }
      );
      if (!response.ok) throw new Error(`NEURON hook returned ${response.status}`);
      const responseBody = await response.text();
      JSON.parse(responseBody);
      stdout.write(responseBody);
    } finally {
      clearTimeout(timeout);
    }
  } catch (error) {
    // Assistant operation must fail open. Never print prompts, responses,
    // credentials, response bodies, or local paths to stderr.
    stderr.write(`NEURON hook failed: ${error instanceof Error ? error.name : "UnknownError"}\n`);
    stdout.write("{}");
  }
}

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}
