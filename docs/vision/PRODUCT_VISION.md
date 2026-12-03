# NEURON — Product Vision

**Working brand:** NEURON  
**Tagline:** One memory. Every intelligence.  
**Category:** Universal AI memory infrastructure and personal context product  
**Status:** Product vision; subject to validation

## The problem

People use multiple AI assistants for different tasks: coding, writing, research, planning, learning, and everyday work. Each assistant typically has an incomplete view of the user's history and ongoing work. Users repeatedly explain their preferences, projects, architecture, decisions, constraints, and current progress.

Useful context becomes fragmented across providers, conversations, devices, and tools. A user's accumulated knowledge is difficult to inspect, export, preserve, and carry to a different assistant.

## The vision

NEURON gives each person a persistent, portable memory layer that is independent of any single AI provider. It captures useful knowledge from supported AI interactions, organizes it into structured and evolving memory, and supplies relevant context to other connected assistants with minimal user effort.

The goal is not to make every AI identical. It is to give each authorized assistant an accurate, relevant understanding of the person and their work.

## The product in one sentence

An open, privacy-first memory layer that automatically captures, organizes, preserves, and shares a user's useful context across supported AI assistants while keeping memory ownership and control with the user.

## Experience principles

### 1. Set up once, benefit continuously

The intended experience is short onboarding followed by automatic operation. Users should not manually copy summaries between assistants. A provider may still require its own authorization or integration setup; the product must explain this honestly.

### 2. The user's memory belongs to the user

The user can inspect, correct, export, migrate, restrict, and delete memory. The data model and export format should not depend on proprietary hosted infrastructure.

### 3. Privacy is architectural

The target is end-to-end encryption for synchronized memory, with user-controlled keys and trusted-client processing. The cloud stores ciphertext and the minimum operational metadata necessary. Encryption does not conceal information intentionally sent in plaintext to an AI provider.

### 4. Remember knowledge, not noise

A useful memory system is not a raw transcript dump. It identifies durable facts, project dossiers, technical decisions, constraints, goals, preferences, events, and temporary working context. Raw source retention is configurable.

### 5. Context should be relevant and scoped

An assistant should receive only the context needed for its current task and allowed by the user's policy. Project context is not automatically personal context; sensitive memories require stricter controls.

### 6. Memory must be explainable

Every extracted memory should link to its origin, indicate whether it was explicit or inferred, record confidence and timestamps, and support correction or deletion.

### 7. Open ecosystem, replaceable components

Use open formats and protocols, publish SDKs, support self-hosting, and avoid provider lock-in. MCP is one integration option, not the only integration mechanism.

## Intended audience

- **Everyday AI users:** Want assistants to remember stable preferences, goals, and relevant personal context without repeated explanations.
- **Developers and technical users:** Need detailed, evolving project memory covering architecture, codebase context, design decisions, constraints, errors, and roadmap.
- **AI application developers:** Want a standard memory API and SDK to provide continuity to their own users.
- **Organizations (later):** Need controlled, auditable memory capabilities with deployment and governance options.

## What success looks like

A user discusses a substantial project with one supported assistant. NEURON captures a detailed project dossier and its source references. The user opens another connected assistant and asks to continue. That assistant receives a compact, relevant context package describing the project architecture, prior decisions, implementation state, constraints, and open work—with no manual re-explanation.

## What NEURON is not

- Not a new general-purpose chatbot or foundation model.
- Not a promise to capture every conversation on every platform.
- Not a guarantee that a connected AI provider cannot see plaintext context sent to it.
- Not an excuse to retain every conversation forever.
- Not a hidden surveillance or employee-monitoring product.
- Not a proprietary lock-in database.
- Not a server-side plaintext semantic-search service under a zero-knowledge label.

## Brand note

NEURON is the selected working name. The name may have existing uses in software and other industries. Trademark, company-name, domain, package-name, and app-store clearance must be completed before public launch. This repository does not establish legal availability.
