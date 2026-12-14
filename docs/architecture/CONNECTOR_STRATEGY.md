# NEURON — Connector Strategy and Capability Register

- **Status:** Active implementation strategy
- **Last research review:** 2026-12-11
- **Authority for product sequencing:** [CLOUD_FIRST_MASTER_PLAN.md](../product/CLOUD_FIRST_MASTER_PLAN.md)

## 1. Principle

NEURON has one normalized cloud memory service and many adapters. No adapter is listed as compatible merely because a provider supports MCP, has a plugin directory, or exposes a similarly named surface.

Capture and retrieval are separate capabilities, and each product surface is verified separately. CLI support does not imply web, IDE, cloud-agent, or mobile support.

## 2. Capability states

- `automatic`: capture or context delivery happens through an official lifecycle mechanism, SDK, or authorized extension during ordinary use.
- `tool_based`: an assistant can call memory tools, but the model/client decides when to invoke them.
- `session_based`: context can be delivered at session start, resume, compaction, or another lifecycle boundary rather than every prompt.
- `manual`: import, paste, share, or copy requires an explicit user action.
- `unknown`: not implemented and verified yet.
- `unsupported`: no accepted mechanism currently exposes the operation.

“Unknown” is the default for every unimplemented entry below. Planned coverage is not a compatibility claim.

## 3. Researched official capabilities

### OpenAI Codex

**Initial priority:** P0 automatic proof.

Official Codex hooks document automatic persistent-memory use cases and include:

- `UserPromptSubmit` with the submitted prompt and `additionalContext` output
- `Stop` with the latest assistant message
- `SessionStart` context on startup, resume, clear, compact, and fork
- `PostToolUse` and other lifecycle events
- Command and MCP-tool handlers
- Plugin-bundled hooks with user trust review

NEURON adapter:

- Capture prompts and completed responses through lifecycle events.
- Retrieve cloud memory in the prompt hook and return bounded `additionalContext`.
- Use session hooks for resume/compaction continuity.
- Package installation through a plugin and the shared NEURON CLI.
- Treat transcript files as optional diagnostics, not a stable primary API.

Source: [OpenAI Codex Hooks](https://developers.openai.com/codex/hooks)

**Implementation on 2026-12-12:** cloud API adapters and CLI hook installation are implemented. A synthetic Codex → Claude Code continuity test passes. Live branded-client setup and behavior remain to be verified.

### Claude Code

**Initial priority:** P0 automatic proof.

Official Claude Code hooks include command, **HTTP**, MCP-tool, prompt, and agent handlers. `UserPromptSubmit` supports `additionalContext`; `Stop`, `SessionStart`, `SessionEnd`, compaction, and tool events are available. Plugins can package hooks.

NEURON adapter:

- Prefer authenticated HTTP hooks where supported so events go directly to the cloud.
- Capture prompts and completed responses through lifecycle events.
- Return bounded context using each event's exact response schema.
- Package setup through a plugin and the shared CLI.
- Preserve fail-open assistant behavior when cloud retrieval is unavailable, while showing connector failure state.

Source: [Claude Code Hooks Reference](https://code.claude.com/docs/en/hooks)

**Implementation on 2026-12-12:** cloud API adapters and CLI hook installation are implemented. The shared synthetic continuity test passes. Live branded-client setup and behavior remain to be verified.

### OpenCode

**Initial priority:** required initial coding-assistant release, immediately after the first Codex/Claude Code proof.

OpenCode documents plugins with tools, lifecycle hooks, session events, prompt/context hooks, model-request hooks, and compaction hooks. Its current plugin API must be pinned and tested rather than inferred from older examples.

NEURON adapter:

- Spike the current plugin API first.
- Capture prompt/response events through supported hooks.
- Inject bounded context through the current context/prompt API.
- Provide an installable npm plugin and guided CLI setup.
- Include compaction continuity where the supported API permits it.

Source: [OpenCode Plugins](https://opencode.ai/docs/plugins)

**Implementation on 2026-12-14:** the V2 plugin uses `prompt` and `context` hooks plus `session.idle` response capture, with non-destructive CLI configuration installation. The tested SDK is `@opencode/plugin` 2.5.1. Synthetic tests pass; live OpenCode application verification remains pending.

### Cursor

**Initial priority:** major adapter after the first proof.

Cursor documents `beforeSubmitPrompt`, `afterAgentResponse`, `stop`, `sessionStart`, tool hooks, and plugin distribution. Automatic capture is therefore promising. The documented `beforeSubmitPrompt` response controls whether submission continues; it does not provide the same arbitrary additional-context output as Codex/Claude Code.

NEURON adapter:

- Capture prompts and responses through official hooks.
- Supply project/session context at `sessionStart` where useful.
- Expose remote MCP tools for query-time retrieval.
- Do not claim per-prompt automatic injection until a supported mechanism is verified.

Source: [Cursor Hooks](https://cursor.com/docs/hooks)

### Gemini CLI and Antigravity

**Initial priority:** verify the currently supported runtime, then implement.

Gemini CLI documents `BeforeAgent` for context, `AfterAgent` for completed turns, model hooks, session hooks, and extension packaging. Its own examples include memory injection and consolidation. Google's coding-agent product lineup is evolving, so the exact supported Gemini CLI/Antigravity surface must be selected at implementation time.

NEURON adapter:

- Verify the maintained runtime and current hook contract.
- Capture through agent/session events.
- Inject through `BeforeAgent` or the current equivalent.
- Package through the supported extension mechanism.

Sources:

- [Gemini CLI Hooks](https://www.geminicli.com/docs/hooks)
- [Gemini API coding-agent resources](https://ai.google.dev/gemini-api/docs/coding-agents)

### ChatGPT plugins and remote MCP

**Initial priority:** remote MCP compatibility after the automatic coding-agent proof; browser automation later.

ChatGPT supports custom remote MCP servers through plugins, authentication, read/write tools, skills, and optional UI/composer integrations. This supports memory search, context retrieval, explicit writes, and project dossier access.

OpenAI's plugin guidelines say not to request or reconstruct full conversation histories and to use context explicitly supplied by the client or model. A native plugin therefore must not be described as automatic whole-conversation capture.

Sources:

- [Add a custom MCP server](https://developers.openai.com/api/docs/guides/custom-mcp-server)
- [OpenAI plugins](https://developers.openai.com/plugins)
- [OpenAI plugin guidelines](https://developers.openai.com/plugins/plugin-guidelines)

### Claude Web/Desktop and remote MCP

**Initial priority:** remote MCP compatibility; browser automation later.

Claude supports custom remote MCP connectors across its consumer and workspace plans, with plan-specific limits. NEURON can expose hosted memory tools through the same cloud endpoint used by other clients.

A connector provides tools, not an automatic stream of every message. Capture/retrieval labels must remain tool-based unless another verified adapter performs the operation automatically.

Source: [Claude custom connectors using remote MCP](https://support.claude.com/en/articles/11175166-getting-started-with-custom-integrations-using-remote-mcp)

### Gemini API and custom agents

**Initial priority:** SDK middleware after the first hosted MCP release.

Gemini's API supports remote MCP tools for applications using the API. This is separate from claiming arbitrary custom MCP support in the consumer Gemini app.

Sources:

- [Gemini API function calling and remote MCP](https://ai.google.dev/gemini-api/docs/function-calling)
- [Gemini Interactions API](https://ai.google.dev/gemini-api/docs/interactions)

## 4. Major coding-assistant coverage register

The initial release sequence starts with Codex, Claude Code, and OpenCode. The following register is the broader coverage backlog. Each row requires implementation and recorded verification before its status changes from `unknown/planned`.

| Assistant/surface                | Preferred integration path                   | Automatic capture target               | Automatic context target                                           | Current implementation status                                                         |
| -------------------------------- | -------------------------------------------- | -------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| OpenAI Codex local/Desktop/IDE   | Official plugin and lifecycle hooks          | Yes                                    | Yes, per prompt/session                                            | API hooks + CLI implemented; synthetic proof passes; real-client verification pending |
| Claude Code terminal/IDE/Desktop | Official HTTP/plugin hooks and MCP           | Yes                                    | Yes, per prompt/session                                            | API hooks + CLI implemented; synthetic proof passes; real-client verification pending |
| OpenCode                         | Official V2 plugin lifecycle hooks           | Prompt capture verified synthetically  | Context injection and idle-response capture verified synthetically | V2 plugin + CLI installer implemented; live application verification pending          |
| Cursor Agents/IDE                | Official hooks + MCP                         | Yes                                    | Session start + MCP; verify per prompt                             | Planned                                                                               |
| Cursor cloud agents              | Repository/project hooks where documented    | Verify by event                        | Verify                                                             | Planned separately                                                                    |
| Gemini CLI                       | Official extension hooks                     | Yes, where current runtime supports it | Yes, `BeforeAgent` or current equivalent                           | Runtime verification required                                                         |
| Antigravity                      | Current official plugin/hook/MCP surface     | Verify                                 | Verify                                                             | Research required                                                                     |
| GitHub Copilot in VS Code        | Official extension/MCP/agent APIs            | Verify                                 | MCP/tools or extension context                                     | Research required                                                                     |
| GitHub Copilot CLI/coding agent  | Official CLI/agent configuration and MCP     | Verify by surface                      | Verify by surface                                                  | Research required                                                                     |
| Cline                            | Official extension/MCP APIs                  | Verify                                 | Verify                                                             | Planned                                                                               |
| Roo Code                         | Official extension/MCP APIs                  | Verify                                 | Verify                                                             | Planned                                                                               |
| Continue                         | Official extension/configuration/MCP APIs    | Verify                                 | Verify                                                             | Planned                                                                               |
| Windsurf                         | Official plugin/MCP/extension APIs           | Verify                                 | Verify                                                             | Research required                                                                     |
| Zed                              | Official extension/MCP/context-server APIs   | Verify                                 | Verify                                                             | Research required                                                                     |
| Aider                            | Official scripting/watch/MCP or wrapper path | SDK/CLI instrumentation preferred      | SDK/CLI instrumentation preferred                                  | Research required                                                                     |
| JetBrains AI Assistant/Junie     | Official JetBrains plugin/agent APIs         | Verify                                 | Verify                                                             | Research required                                                                     |
| Amazon Q Developer               | Official IDE/CLI extension APIs              | Verify                                 | Verify                                                             | Research required                                                                     |
| Sourcegraph coding assistants    | Official extension/agent/MCP APIs            | Verify                                 | Verify                                                             | Research required                                                                     |
| Custom OpenAI agents             | SDK middleware + remote MCP                  | Yes                                    | Yes                                                                | Planned                                                                               |
| Custom Anthropic agents          | Agent SDK/hooks/middleware + MCP             | Yes                                    | Yes                                                                | Planned                                                                               |
| Custom Gemini agents             | SDK middleware + remote MCP                  | Yes                                    | Yes                                                                | Planned                                                                               |

## 5. Consumer-assistant coverage

| Surface              | Capture strategy                                             | Retrieval strategy                        | Honest initial classification          |
| -------------------- | ------------------------------------------------------------ | ----------------------------------------- | -------------------------------------- |
| ChatGPT Web/Desktop  | Remote MCP explicit writes; later authorized browser adapter | MCP tools or extension composer insertion | Tool-based initially                   |
| Claude Web/Desktop   | Remote MCP explicit writes; later authorized browser adapter | MCP tools or extension composer insertion | Tool-based initially                   |
| Gemini Web           | Import/share; later authorized browser adapter               | Copy context or later extension insertion | Manual/unknown initially               |
| Other web assistants | Generic import/paste; provider adapter when justified        | Copy context or provider adapter          | Manual fallback                        |
| Mobile assistants    | Share/import where supported                                 | MCP where supported, otherwise copy       | Manual/tool-based; no background claim |

## 6. Shared connector contract

Every adapter normalizes to a versioned cloud event containing:

- Account and authenticated connector identity
- Provider, surface, adapter version, and installation ID
- Provider conversation and message identifiers where available
- Idempotency key and content hash
- Author role and text/attachment segments
- Occurred/captured timestamps
- Working directory, repository, workspace, or project hints
- Source URI where safe and useful
- Capability and retention context

Adapters never supply a different account ID through untrusted payload data. The authenticated credential determines ownership.

## 7. Verification requirements per adapter

An adapter is marked supported only after:

1. Its official mechanism and required plan/permissions are documented.
2. Synthetic fixtures cover event normalization and malformed input.
3. Idempotent capture and retry tests pass.
4. Context size and permission tests pass.
5. The real client completes a manually authorized end-to-end test.
6. Failure behavior is visible and does not silently report pending data as saved.
7. The capability register records the tested client version and date.
8. Provider-specific limitations are included in setup and connection UI.

For browser adapters, add recorded synthetic DOM fixtures and live selector/injection checks. For CLI/IDE adapters, test installation and upgrade paths on supported operating systems.

## 8. MCP and authentication references

- [MCP authorization specification](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization)
- [Better Auth MCP plugin](https://better-auth.com/docs/plugins/mcp)

Remote MCP uses OAuth-protected cloud resources. CLI installation uses device authorization where supported. Tokens are scoped and revocable, and must not be committed to project configuration.

## 9. Hosted MCP implementation on 2026-12-14

`POST /mcp` now serves the stateless MCP 2026-07-28 protocol through the official SDK with resource-bound JWT access tokens, CIMD metadata, PKCE, and protected-resource discovery. Available tools are `memory_search`, `memory_get_context`, `memory_remember`, and `project_get_dossier`, with separate `mcp:read` and `mcp:write` scopes.

Tests verify unauthenticated challenges, discovery/405 behavior, a complete dynamic-registration + PKCE + consent + token-exchange flow, authorized tool calls, and rejection of writes without `mcp:write`. MCP remains tool-based, not automatic whole-conversation capture. Production sign-in/consent pages and signed-query verification are implemented. Verification in actual ChatGPT, Claude, Cursor, and other MCP clients remains pending.
