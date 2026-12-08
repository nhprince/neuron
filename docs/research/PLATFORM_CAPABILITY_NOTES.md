# NEURON — Platform Capability Notes

**Checked:** 2026-12-03  
**Purpose:** Record integration constraints that affect NEURON's promise of automatic cross-assistant memory.

This document is a dated snapshot. Provider interfaces, plans, permissions, and terms change; re-verify before implementing or documenting a production capability.

## Model Context Protocol

MCP is useful for exposing memory tools and resources to AI clients. It is not itself a universal event stream for all conversations. A client may expose tools without exposing complete message history, and the model may need to invoke a tool rather than automatically sending every turn.

Implication: NEURON needs distinct mechanisms for:

- Capture: how conversation content/events enter the trusted memory client.
- Retrieval: how a connected assistant requests and receives relevant memories.
- Synchronization: how encrypted records move between the user's devices.

## Claude custom connectors

Anthropic's current public help documentation describes custom connectors using remote MCP and states that Claude clients connect to the remote MCP server from Anthropic's cloud infrastructure. Local MCP configuration in Claude Desktop is a separate mechanism.

Implication: A remote Claude connector should not be assumed to call a local process on the user's device. A design that needs client-side decryption must provide a supported trusted-client bridge or use a different integration path. Do not give a public remote MCP server the user's long-term decryption keys just to make the integration work.

Primary source:

- https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp

## ChatGPT custom MCP connections

OpenAI's current help documentation explains custom MCP server connections, security considerations, client/workspace restrictions, and the use of Secure MCP Tunnel for supported local/private MCP server scenarios. The exact available capability depends on plan and workspace configuration.

Implication: NEURON should not assume every user has access to the same MCP features, or that an arbitrary local server is directly reachable from ChatGPT. Provider adapter setup should verify capability and show exact limitations.

Primary source:

- https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt

## Practical integration policy

- Verify the provider's official documentation and terms before each adapter release.
- Build capability tests for capture and retrieval separately.
- Distinguish user-triggered retrieval from automatic context injection.
- Never promise invisible background monitoring where the provider does not permit it.
- Maintain a tested capability matrix with date and plan/workspace assumptions.
- Use narrow scopes and explain provider access to plaintext context.

## Further reading

- MCP specification: https://modelcontextprotocol.io/specification
- Claude custom connectors: https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp
- ChatGPT custom MCP connections: https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt
