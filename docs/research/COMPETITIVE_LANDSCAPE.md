# NEURON — Competitive Landscape

**Research date:** 2026-12-03  
**Purpose:** Identify overlapping products and sharpen the problem NEURON must solve.  
**Caution:** This is an initial public-information scan, not exhaustive market research or a legal analysis.

## 1. Why this market is not empty

Persistent memory for AI agents, cross-client MCP memory, temporal context graphs, and self-hosted memory infrastructure are already active areas. NEURON should not claim to invent AI memory or shared memory across clients.

The opportunity must be based on a clear combination of user experience, security model, detailed memory quality, portability, and provider interoperability.

## 2. Relevant projects

### Mem0

- Official project: https://github.com/mem0ai/mem0
- Documentation: https://docs.mem0.ai/
- Mem0 offers managed and open-source memory infrastructure for AI applications.
- Its documented flow accepts conversation messages, extracts memories, and retrieves relevant results for an application to insert into a later model request.
- Its current open-source documentation describes self-hosting, SDK/library usage, REST operations, and configurable LLM/embedder/vector components.
- It also documents browser-extension and framework integrations in its repository.

**Overlap with NEURON:** Memory extraction, storage, search, SDKs, self-hosting, and cross-assistant experiences.

**Potential NEURON distinction to validate:** User-controlled E2EE cloud vault, detailed cross-provider capture as a first-class consumer experience, and a consistent ownership/export model.

Sources:

- https://github.com/mem0ai/mem0
- https://github.com/mem0ai/mem0/blob/main/docs/open-source/overview.mdx
- https://github.com/mem0ai/mem0/blob/main/docs/core-concepts/how-it-works.mdx

### Letta

- Website: https://www.letta.com/
- Documentation: https://docs.letta.com/
- Letta focuses on stateful agents with persistent identity, memory, tools, and conversation history.
- Its documentation describes a Git-backed memory filesystem (MemFS) that can be inspected and edited, and shared memory across agent conversations.
- It also documents memory maintenance and background "dreaming" workflows.

**Overlap with NEURON:** Durable memory, editable memory, cross-session continuity, memory organization.

**Potential NEURON distinction to validate:** Provider-neutral memory owned by a person and shared across independent third-party assistants, rather than persistent state centered on a Letta agent.

Sources:

- https://docs.letta.com/configuration/memory
- https://docs.letta.com/concepts/stateful-agents

### Zep and Graphiti

- Zep: https://www.getzep.com/
- Graphiti: https://github.com/getzep/graphiti
- Zep documents a temporal context graph for agent memory and enterprise context.
- Graphiti models entities, relationships, episodes, and time-valid facts; its design addresses changing facts and graph-assisted retrieval.

**Overlap with NEURON:** Temporal facts, entities, relationships, memory provenance, retrieval, and project context.

**Potential NEURON distinction to validate:** Personal ownership, portable client-side memory and encrypted sync, plus automatic consumer-facing integration.

Sources:

- https://help.getzep.com/overview
- https://help.getzep.com/v2/understanding-the-graph
- https://www.getzep.com/platform/graphiti/

### OpenMemory projects

"OpenMemory" is used by multiple repositories and projects; it is not one unique implementation. Relevant variants include:

- Mem0's OpenMemory project: https://mem0.ai/blog/introducing-openmemory-mcp
- A Cloudflare-native open-source project: https://github.com/andrew-bierman/openmemory
- Local MCP memory projects such as https://github.com/OpenTech-Lab/openmemory

These projects demonstrate that shared memory across MCP-compatible clients and local-first or cloud-backed approaches are already being pursued.

**Overlap with NEURON:** Cross-client memory, MCP integration, memory APIs, automatic or background ingestion, and graph-aware recall.

**Potential NEURON distinction to validate:** A carefully specified E2EE model with a consumer-grade setup experience, detailed source-grounded project dossiers, provider-specific automatic capture, and an open portable memory format.

Sources:

- https://mem0.ai/blog/introducing-openmemory-mcp
- https://github.com/andrew-bierman/openmemory
- https://github.com/OpenTech-Lab/openmemory

## 3. Competitive summary

| Capability                       | Mem0                                               | Letta                            | Zep/Graphiti                     | OpenMemory variants            | NEURON target              |
| -------------------------------- | -------------------------------------------------- | -------------------------------- | -------------------------------- | ------------------------------ | -------------------------- |
| Persistent AI memory             | Yes                                                | Yes                              | Yes                              | Yes                            | Yes                        |
| Structured/semantic retrieval    | Yes                                                | Yes                              | Yes                              | Varies                         | Yes                        |
| Detailed project dossiers        | Can be built                                       | Agent memory                     | Context graph                    | Varies                         | First-class goal           |
| MCP integration                  | Available integrations                             | Ecosystem integrations           | Integrations vary                | Core focus in several variants | Core adapter               |
| Cross-assistant portability      | Possible through integration                       | Primarily agent ecosystem        | Possible via apps                | Core focus                     | Core product goal          |
| Local/self-host option           | Yes                                                | Yes / local modes                | Open-source Graphiti             | Yes in multiple variants       | Yes                        |
| User-controlled E2EE cloud vault | Not assumed; verify per offering                   | Not assumed; verify per offering | Not assumed; verify per offering | Varies                         | Core security target       |
| Automatic browser capture        | Repository documents browser-extension integration | Not primary focus                | Not primary focus                | Some variants                  | Planned, provider-specific |
| Consumer one-time setup          | Varies                                             | Varies                           | Developer-oriented               | Varies                         | Core UX goal               |

Do not treat the table as a final product-by-product security certification. Each project's current implementation, plan, license, and security model must be reviewed before making comparative marketing claims.

## 4. NEURON's differentiation hypothesis

The strongest thesis is not "a database that remembers." It is:

**A personal memory ownership layer that feels automatic to consumers, is interoperable for developers, and is architected so the managed vault cannot read stored memories.**

This thesis only holds if we can deliver all of the following:

1. Reliable provider-specific capture, not just a manual save tool.
2. High-quality detailed memory extraction with source grounding.
3. Safe and relevant retrieval into a different AI assistant.
4. Practical client-side decryption across remote and local integrations.
5. Straightforward setup, device recovery, export, and deletion.
6. Open schemas and SDKs that enable migration away from NEURON.

## 5. Risks to the thesis

- Existing projects may already cover much of the proposed experience.
- MCP-only implementations may be faster to build but may not capture every conversation automatically.
- Strong E2EE complicates remote model extraction and retrieval.
- Browser capture may be fragile or disallowed for some services.
- Users may prefer simple local memory over a hybrid cloud service.
- Detailed retention may create privacy and storage burdens.

## 6. Research next steps

- Run hands-on comparisons with Mem0, Letta, Graphiti, and at least two OpenMemory implementations.
- Test the same multi-session project scenario across products.
- Record actual supported integrations and automation behavior.
- Inspect licenses and contribution models.
- Review security architecture and metadata exposure from primary documentation and code.
- Interview developers and non-technical multi-assistant users.
- Revisit the differentiation thesis before implementation scope is frozen.
