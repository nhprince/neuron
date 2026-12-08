# NEURON — Glossary

| Term                   | Meaning                                                                                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Adapter                | Provider-specific component translating an AI platform's interface into NEURON's provider-neutral contract.                                                   |
| Context packet         | A temporary, permission-filtered bundle of relevant memories supplied to an AI assistant for a specific task.                                                 |
| Companion              | User-controlled local runtime responsible for trusted memory processing, key operations, indexing, and synchronization.                                       |
| E2EE                   | End-to-end encryption: only authorized endpoints controlled by the user can decrypt synchronized content.                                                     |
| Evidence span          | A source excerpt or encrypted reference supporting a memory claim.                                                                                            |
| Episodic memory        | Time-bound record of an important event or conversation outcome.                                                                                              |
| Inference              | A conclusion derived from source information but not explicitly stated as a fact.                                                                             |
| MCP                    | Model Context Protocol, an open protocol for connecting AI applications to tools and context. It is not a universal conversation-capture stream.              |
| Memory dossier         | A structured, evolving overview of a project or domain assembled from individual memory records.                                                              |
| Memory item            | A structured fact, preference, decision, relationship, or other knowledge unit with provenance and lifecycle metadata.                                        |
| Provenance             | Information about where a memory came from and what evidence supports it.                                                                                     |
| Source event           | A normalized event captured from an authorized source, such as a conversation message or explicit user input.                                                 |
| Trusted client         | A user-authorized device or runtime permitted to process plaintext memory and hold/use decryption keys.                                                       |
| Vault                  | The cloud synchronization and backup service intended to store encrypted memory records and minimal operational metadata.                                     |
| Zero-knowledge storage | A service design where the storage provider cannot decrypt user data. The claim must account for metadata, recovery, telemetry, and all plaintext processors. |
