# NEURON — Integration Strategy

**Status:** Historical integration principles; the active researched capability register is [CONNECTOR_STRATEGY.md](CONNECTOR_STRATEGY.md).

> The initial sequence is Codex and Claude Code lifecycle hooks, then OpenCode and hosted MCP, followed by the broader coding-assistant register and browser adapters. All unimplemented integrations remain planned/unknown rather than supported.

## 1. Why multiple integration methods are necessary

There is no single universal interface that guarantees background access to every conversation across every AI application. Provider tools, MCP connectors, browser permissions, desktop APIs, and export mechanisms expose different capabilities.

NEURON should provide a provider-neutral core with independent adapters. It must not equate "MCP connected" with "all messages are captured automatically."

## 2. Integration methods

### MCP

Use MCP where an AI client supports custom tools or context resources. Typical capabilities include querying relevant memory, adding a memory, updating a memory, and managing project context.

Important constraints:

- MCP is a context/tool integration protocol, not a global conversation-monitoring API.
- A model/client chooses when and how tools are invoked.
- The MCP host may not expose full conversation history.
- Some remote MCP calls run in provider infrastructure, not on the user's machine.
- A remote server must not be given plaintext decryption access merely to simplify integration.
- A trusted local MCP server or supported secure tunnel may be necessary for client-side decryption and retrieval.

MCP can improve retrieval and explicit writes, but it is not sufficient alone for guaranteed automatic capture.

### Browser extension

For supported browser-based AI applications, a browser extension may observe conversation UI events and offer context injection.

Requirements:

- Per-site adapters; no universal DOM assumptions.
- Narrow host permissions and explicit user consent.
- Follow the provider's terms, policies, and applicable law.
- Avoid unrelated web activity collection.
- Handle dynamic UI, streaming, virtualization, edits, retries, and conversation navigation.
- Use local processing where possible.
- Clearly expose paused/active state.
- Do not bypass technical access controls or scrape private APIs contrary to platform rules.

Risks: UI changes, content security policies, extension compromise, and provider restrictions. Browser capture should be treated as a separately tested integration, not a guaranteed universal feature.

### Desktop companion

A desktop app can:

- Maintain a trusted local runtime.
- Manage device keys and local storage.
- Provide local MCP endpoints where compatible.
- Coordinate browser extension and local integrations.
- Run local extraction/indexing.
- Keep encrypted sync queue while offline.

The local service must authenticate local clients and protect against other processes connecting to it. Bind only to loopback or another explicitly secured channel and use short-lived tokens/capability checks.

### Native provider APIs

Use a provider's official API when it exposes conversation content or events with appropriate authorization. Verify exact scopes, retention, webhook support, and whether the API provides the data needed for automatic capture.

### SDK and open protocol

Publish SDKs so AI applications can integrate directly:

- Request relevant user context.
- Write a source event or candidate memory.
- Read/write project dossier updates.
- Enforce per-application scopes.
- Attach provenance and provider identity.
- Use a stable versioned schema.

## 3. Connector capability model

Each adapter should publish a manifest such as:

```json
{
  "provider": "example-assistant",
  "adapter_version": "0.1.0",
  "capabilities": {
    "capture_conversation": "supported",
    "capture_selected_content": "supported",
    "retrieve_context": "supported",
    "write_memory": "supported",
    "background_operation": "limited"
  },
  "required_permissions": ["..."],
  "data_flow": "trusted-client",
  "known_limitations": ["..."]
}
```

Capability values may be `supported`, `limited`, `unsupported`, or `unknown`. Never infer capability from product branding alone.

## 4. Normalized connector contract

Adapters should translate source-specific events into a versioned neutral envelope containing:

- Stable event ID and idempotency key.
- Provider and adapter identity/version.
- Conversation/thread identifier (opaque where possible).
- Message/event author role.
- Content segments and modality references.
- Event timestamps and ordering information.
- Source location/reference.
- Permission and retention policy context.
- Integrity metadata where available.

The normalized event should be stored only after applying the user's capture and retention policy.

## 5. Context retrieval contract

An integration requests a context package with:

- User/device/integration identity.
- Current task or prompt context, if the provider exposes it.
- Project/scope hints.
- Allowed categories.
- Sensitivity policy.
- Maximum token budget.
- Request reason and correlation ID.

The trusted client authenticates, checks scope, retrieves relevant memory, filters it, and delivers a context packet. An integration should not be able to request unrestricted memory unless the user explicitly grants that scope.

## 6. Integration rollout plan

1. Prototype with one client whose integration path is controllable and testable.
2. Validate a separate capture route and retrieval route.
3. Add a second different AI client to prove portability.
4. Build browser adapters only after validating provider policy and technical stability.
5. Add desktop companion and local MCP where it improves the trusted-client boundary.
6. Publish SDK/API for application developers.
7. Maintain a public integration capability matrix with last-verified dates.

## 7. Current compatibility claims

At this discovery stage, no provider should be listed as fully compatible until a working adapter is implemented and tested. Provider-specific capabilities, plans, workspace settings, and platform terms may change. Re-verify before each release.

## 8. User-facing integration status

Show distinct statuses:

- **Connected:** authorization is valid.
- **Capturing:** automatic source events are being received.
- **Retrieving:** context requests can be served.
- **Limited:** some operations require manual action or are unavailable.
- **Paused:** user disabled the connector.
- **Needs attention:** authorization or sync failure.

This prevents a misleading single "connected" badge.
