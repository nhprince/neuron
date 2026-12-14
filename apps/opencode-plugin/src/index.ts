import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { Plugin } from "@opencode/plugin";

interface StoredConnection {
  apiUrl: string;
  secret: string;
}

export interface NeuronPluginDependencies {
  apiUrl?: string;
  token?: string;
  credentialsPath?: string;
  fetchImpl?: typeof fetch;
}

interface ResolvedConnection {
  apiUrl: string;
  token: string;
}

async function storedConnection(path?: string): Promise<StoredConnection | null> {
  try {
    const credentialsPath = path ?? join(homedir(), ".neuron", "credentials.json");
    const parsed = JSON.parse(await readFile(credentialsPath, "utf8")) as {
      connections?: Record<string, StoredConnection>;
    };
    return parsed.connections?.opencode ?? null;
  } catch {
    return null;
  }
}

async function resolveConnection(
  options: Record<string, unknown>,
  dependencies: NeuronPluginDependencies
): Promise<ResolvedConnection> {
  const stored = await storedConnection(dependencies.credentialsPath);
  const apiUrl =
    dependencies.apiUrl ??
    (typeof options.apiUrl === "string" ? options.apiUrl : undefined) ??
    process.env.NEURON_API_URL ??
    stored?.apiUrl;
  const token = dependencies.token ?? process.env.NEURON_TOKEN ?? stored?.secret;
  if (!apiUrl || !token) throw new Error("NEURON OpenCode connector is not configured");
  return { apiUrl: apiUrl.replace(/\/+$/, ""), token };
}

export function createNeuronPlugin(dependencies: NeuronPluginDependencies = {}) {
  return Plugin.define({
    id: "neuron",
    async setup(ctx) {
      const connection = await resolveConnection(ctx.options, dependencies);
      const fetchImpl = dependencies.fetchImpl ?? fetch;
      const promptContexts = new Map<string, string>();
      const capturedAssistantMessages = new Set<string>();
      const abort = new AbortController();

      const post = async (event: "user-prompt-submit" | "stop", body: unknown) => {
        const response = await fetchImpl(`${connection.apiUrl}/v1/hooks/opencode/${event}`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${connection.token}`
          },
          body: JSON.stringify(body),
          signal: abort.signal
        });
        if (!response.ok) throw new Error(`NEURON hook returned ${response.status}`);
        return (await response.json()) as {
          hookSpecificOutput?: { additionalContext?: string };
        };
      };

      const promptRegistration = await ctx.session.hook("prompt", async (event) => {
        promptContexts.delete(event.sessionID);
        try {
          const result = await post("user-prompt-submit", {
            hook_event_name: "UserPromptSubmit",
            session_id: event.sessionID,
            turn_id: event.messageID,
            prompt: event.prompt.text,
            cwd: ctx.location.project.canonical || ctx.location.directory
          });
          const additionalContext = result.hookSpecificOutput?.additionalContext;
          if (additionalContext) promptContexts.set(event.sessionID, additionalContext);
        } catch (error) {
          console.error("NEURON OpenCode prompt capture failed", {
            name: error instanceof Error ? error.name : "UnknownError"
          });
        }
      });

      const contextRegistration = await ctx.session.hook("context", (event) => {
        const additionalContext = promptContexts.get(event.sessionID);
        if (additionalContext) event.system.push({ type: "text", text: additionalContext });
      });

      void (async () => {
        try {
          for await (const event of ctx.event.subscribe({
            types: ["session.idle"],
            signal: abort.signal
          })) {
            try {
              const messages = await ctx.session.context({ sessionID: event.data.sessionID });
              const assistant = [...messages]
                .reverse()
                .find((message) => message.type === "assistant");
              if (!assistant || capturedAssistantMessages.has(assistant.id)) continue;
              const text = assistant.content
                .filter((part) => part.type === "text")
                .map((part) => part.text)
                .join("\n")
                .trim();
              if (!text) continue;
              await post("stop", {
                hook_event_name: "Stop",
                session_id: event.data.sessionID,
                turn_id: assistant.id,
                last_assistant_message: text,
                cwd: ctx.location.project.canonical || ctx.location.directory
              });
              capturedAssistantMessages.add(assistant.id);
            } catch (error) {
              console.error("NEURON OpenCode response capture failed", {
                name: error instanceof Error ? error.name : "UnknownError"
              });
            }
          }
        } catch (error) {
          if (!abort.signal.aborted) {
            console.error("NEURON OpenCode event subscription failed", {
              name: error instanceof Error ? error.name : "UnknownError"
            });
          }
        }
      })();

      return async () => {
        abort.abort();
        await promptRegistration.dispose();
        await contextRegistration.dispose();
      };
    }
  });
}

export default createNeuronPlugin();
