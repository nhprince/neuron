# Security Policy

NEURON is in its early documentation and discovery phase. No production application or cryptographic implementation is currently declared complete.

## Reporting a vulnerability

Please do not publish exploitable details in a public issue.

Use GitHub's private vulnerability reporting feature for this repository when available. If it is not enabled, contact the repository owner through a verified private contact channel listed on the GitHub profile and request a secure reporting method.

Include:

- A clear description of the issue.
- Affected component, version, or commit.
- Reproduction steps or proof of concept.
- Potential impact and realistic attacker requirements.
- Any suggested mitigation.

Do not include real user memories, credentials, private keys, recovery material, or personal data in reports.

## Scope priorities

High-priority security areas include:

- Plaintext exposure in cloud services, logs, analytics, or crash reports.
- Unauthorized memory retrieval or context delivery.
- Key compromise or insecure key recovery.
- Device enrollment/revocation bypass.
- Cross-user data access.
- Sync replay, rollback, or tampering.
- Prompt injection or memory poisoning that results in unauthorized actions or disclosure.
- Malicious or over-privileged browser/desktop integration behavior.

## Current security status

- A security requirements document exists.
- A production threat model, cryptographic protocol review, penetration test, and independent audit have not yet been completed.
- Do not rely on NEURON for sensitive production data until implementation and security reviews are complete.

## Responsible disclosure

Please give maintainers a reasonable opportunity to investigate and fix issues before public disclosure. Coordinated disclosure timelines should be agreed with the reporter.
