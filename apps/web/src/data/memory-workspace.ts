import { MemoryManagementService, type MemoryRepository } from "@neuron/memory-core";
import { createLocalMemoryWorkspace } from "./local-memory-repository";

/**
 * The application's memory workspace.
 *
 * One instance for the lifetime of the page, so a memory created in the Memory
 * Library is still there when the user opens its project dossier, and so both
 * survive a reload - which is the difference between a preview and a product.
 *
 * This is deliberately NOT encrypted: see the note in local-memory-repository.ts.
 * When the reviewed cipher lands, this module is where the encrypted repository
 * replaces the plaintext one, and nothing above it changes, because everything
 * above it talks to MemoryRepository.
 */
const workspace = createLocalMemoryWorkspace();

export const memoryRepository: MemoryRepository = workspace.repository;

export const memoryService = new MemoryManagementService(memoryRepository);

/** The raw store, for callers that need to ingest source events. */
export const memoryStore = workspace.store;

/**
 * Idempotent upsert used by the sync path, re-exported so callers do not reach
 * through to the repository's internals.
 */
export const upsertMemoryRecord = (record: Parameters<typeof memoryStore.upsertRecord>[0]) =>
  memoryStore.upsertRecord(record);
