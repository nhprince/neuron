# ADR-0008: Initial open-source license

**Status:** Accepted
**Date:** 2026-12-09
**Decision owner:** NEURON maintainer

## Context

The repository was released with `"license": "UNLICENSED"` and a README note stating that license selection was pending. That is a real blocker: without an explicit license, no one may legally use, modify or contribute to the code, and the project's stated open-source intent is not enforceable.

`docs/OPEN_QUESTIONS.md` recorded two unresolved sub-questions — which license family, and whether all components share one license.

The project's goals that bear on the choice:

- The product is a privacy-first, user-owned memory layer. Its value proposition is that users can inspect what they are running, which means the source must be genuinely usable by third parties, not merely visible.
- The intended audience includes AI app developers consuming an SDK, per the PRD. Corporate integrators commonly have legal restrictions on network-copyleft dependencies.
- The system is cryptographic and end-to-end encrypted, which raises the salience of patent questions relative to an ordinary permissive project.
- A hosted service is intended, so the maintainer may later want to distinguish an open-source core from a commercial offering.

## Decision

Adopt **Apache License 2.0** for the entire repository, with **Developer Certificate of Origin (DCO)** sign-off for contributions.

One license applies to all applications and packages. Contributions are accepted under the same terms, and every commit carries a `Signed-off-by` line via `git commit -s`.

## Rationale

**Apache-2.0 over MIT.** The two grant near-identical permissions, but Apache-2.0 adds an explicit patent grant and a patent-retaliation clause. For a project whose differentiating feature is cryptographic extraction and encrypted synchronization, explicit patent coverage is worth the longer license text.

**Apache-2.0 over AGPL-3.0.** Network copyleft would prevent a third party from taking the work and offering it as a closed service, which is a legitimate concern for a planned cloud vault. Rejected for now because:

- It mechanically conflicts with the PRD's target of an SDK consumed by AI application developers, many of whom sit behind organisational AGPL prohibitions.
- Its compliance obligations fall on downstream users far more heavily than Apache-2.0's, which works against the project's openness goals.
- The transparent-auditability goal — "people know what they are using" — is satisfied by publishing auditable source under any OSI-approved license, and does not require copyleft.

**Apache-2.0 over LGPL/MPL-style weak copyleft.** Those suit libraries whose authors want to keep improvements to the library itself open while allowing proprietary surrounding applications. That is a real model, but it is more complex for contributors and this repository does not currently need it.

**One license for all components.** Separate per-component licenses are warranted when a repository mixes genuinely independent works with different provenance or dependency constraints. This repository is a single product; its dependencies are a coherent set, and a single license keeps compliance simple for users.

**DCO rather than a CLA.** A DCO records that the contributor had the right to submit their work under Apache-2.0. It transfers no additional rights, so it imposes no friction beyond a sign-off flag. A CLA would be required to preserve a future dual-licensing option, but that option is not currently needed and a CLA is a meaningful barrier to contribution for a project still building its contributor base.

## Consequences

- Anyone may use, modify, distribute and build on the code, including commercially, provided they retain the applicable notices, state their changes, and pass on the license text.
- Contributors grant an explicit patent license, which terminates for anyone initiating patent litigation alleging the work infringes.
- Apache-2.0 does _not_ grant use of the NEURON name or the maintainer's trademarks. This interacts directly with ADR-0002: NEURON is a working name that still requires trademark clearance before launch, and this license does not confer any rights in it.
- Reverting to a stronger copyleft later, or dual-licensing, would require the agreement of every contributor whose changes are still present. The DCO keeps this manageable because it does not transfer copyright, so re-licensing would still need individual consent.
- The archived Google Stitch handoff under `docs/design/STITCH_HANDOFF_V1/` is third-party generated output retained as a design reference. It is not authored by the maintainer, is not covered by this grant, and is left unmodified. Anyone reusing those files must establish their own rights to them. If the archive should be removed entirely rather than retained under an unclear status, that is a separate decision.

## Review

Revisit if: the project pursues a commercial hosted offering and wants stronger protection against closed forks; outside contribution volume makes the DCO's per-commit sign-off onerous; or the component set grows to include genuinely independent works with different provenance.
