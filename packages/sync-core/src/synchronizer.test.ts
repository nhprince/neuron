import { describe, expect, it } from "vitest";
import type { MemoryItem } from "@neuron/contracts";
import { ListSyncEndpoint, MemorySynchronizer, syncOrderKey } from "./synchronizer";

function memory(id: string, overrides: Partial<MemoryItem> = {}): MemoryItem {
  return {
    schemaVersion: 1,
    id,
    kind: "knowledge",
    scope: { type: "global" },
    title: `Memory ${id}`,
    content: `Content of ${id}.`,
    tags: [],
    sourceRefs: ["manual"],
    epistemicStatus: "explicit",
    confidence: 1,
    sensitivity: "personal",
    lifecycle: "active",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    version: 1,
    ...overrides
  };
}

function synchroniser() {
  return new MemorySynchronizer({ clock: () => new Date("2026-12-09T12:00:00.000Z"), pageSize: 3 });
}

describe("MemorySynchronizer", () => {
  it("moves records from a peer into a local store", async () => {
    const local = new ListSyncEndpoint();
    const remote = new ListSyncEndpoint([memory("a"), memory("b"), memory("c")]);

    const outcome = await synchroniser().synchronise("conn", local, remote);

    expect(outcome.pulled).toBe(3);
    expect(outcome.pushed).toBe(0);
    expect(
      local
        .all()
        .map((r) => r.id)
        .sort()
    ).toEqual(["a", "b", "c"]);
  });

  it("moves local records out to a peer", async () => {
    const local = new ListSyncEndpoint([memory("x"), memory("y")]);
    const remote = new ListSyncEndpoint();

    const outcome = await synchroniser().synchronise("conn", local, remote);

    expect(outcome.pushed).toBe(2);
    expect(outcome.pulled).toBe(0);
    expect(
      remote
        .all()
        .map((r) => r.id)
        .sort()
    ).toEqual(["x", "y"]);
  });

  it("is idempotent: a second sync moves nothing", async () => {
    const local = new ListSyncEndpoint([memory("a")]);
    const remote = new ListSyncEndpoint([memory("b")]);
    const sync = synchroniser();

    const first = await sync.synchronise("conn", local, remote);
    const second = await sync.synchronise("conn", local, remote);

    expect(first.pulled + first.pushed).toBe(2);
    expect(second.pulled).toBe(0);
    expect(second.pushed).toBe(0);
    expect(second.duplicates).toBeGreaterThan(0);
    // And the stores hold one copy each, not two.
    expect(local.all()).toHaveLength(2);
    expect(remote.all()).toHaveLength(2);
  });

  it("delivers newly created records on the next sync, and only those", async () => {
    const local = new ListSyncEndpoint();
    const remote = new ListSyncEndpoint([memory("first")]);
    const sync = synchroniser();

    await sync.synchronise("conn", local, remote);
    remote.write([memory("second")]);

    const outcome = await sync.synchronise("conn", local, remote);

    expect(outcome.pulled).toBe(1);
    expect(local.get("second")).toBeDefined();
  });

  it("propagates a deletion as an ordinary record", async () => {
    const local = new ListSyncEndpoint([memory("keep")]);
    const remote = new ListSyncEndpoint([memory("gone", { lifecycle: "deleted", version: 2 })]);
    const sync = synchroniser();

    await sync.synchronise("conn", local, remote);

    // The tombstone arrived as a memory record with a deleted lifecycle, rather
    // than through a separate delete channel that could be missed.
    expect(local.get("gone")?.lifecycle).toBe("deleted");
  });

  it("propagates an edit to a record that was already synced", async () => {
    // This is the regression test for a bug found in browser verification: a
    // read cursor indexed by position silently skipped an edit, because editing
    // a record moves it later in the ordering while the cursor had passed it.
    const local = new ListSyncEndpoint([memory("shared")]);
    const remote = new ListSyncEndpoint();
    const sync = synchroniser();

    await sync.synchronise("conn", local, remote);
    expect(remote.get("shared")?.version).toBe(1);

    // Edit it centrally.
    local.write([memory("shared", { title: "Edited title", version: 2 })]);
    const outcome = await sync.synchronise("conn", local, remote);

    expect(outcome.pushed).toBe(1);
    expect(remote.get("shared")?.title).toBe("Edited title");
    expect(remote.get("shared")?.version).toBe(2);
  });

  it("propagates a deletion of a record that was already synced", async () => {
    const local = new ListSyncEndpoint([memory("keep"), memory("gone")]);
    const remote = new ListSyncEndpoint();
    const sync = synchroniser();

    await sync.synchronise("conn", local, remote);
    expect(remote.get("gone")?.lifecycle).toBe("active");

    local.write([memory("gone", { lifecycle: "deleted", version: 2 })]);
    const outcome = await sync.synchronise("conn", local, remote);

    expect(outcome.pushed).toBe(1);
    expect(remote.get("gone")?.lifecycle).toBe("deleted");
  });

  it("resolves a version conflict by applying the newer record, and reports the loss", async () => {
    const local = new ListSyncEndpoint([
      memory("shared", { title: "Local edit", version: 3, updatedAt: "2026-12-02T00:00:00.000Z" })
    ]);
    const remote = new ListSyncEndpoint([
      memory("shared", { title: "Remote edit", version: 2, updatedAt: "2026-12-03T00:00:00.000Z" })
    ]);

    const outcome = await synchroniser().synchronise("conn", local, remote);

    // The remote's older record is refused rather than allowed to clobber the
    // newer local one, and the loss is reported so a caller can surface it.
    expect(outcome.conflicts.length).toBeGreaterThan(0);
    expect(outcome.conflicts[0]?.incoming.title).toBe("Remote edit");
    expect(local.get("shared")?.title).toBe("Local edit");
    // The push then carries the newer record out, so both sides converge.
    expect(remote.get("shared")?.title).toBe("Local edit");
    expect(remote.get("shared")?.version).toBe(3);
  });

  it("does not overwrite a newer record with an older one arriving late", async () => {
    const local = new ListSyncEndpoint([memory("shared", { version: 5, title: "Newest" })]);
    const remote = new ListSyncEndpoint([memory("shared", { version: 2, title: "Stale" })]);

    await synchroniser().synchronise("conn", local, remote);

    expect(local.get("shared")?.title).toBe("Newest");
    expect(local.get("shared")?.version).toBe(5);
  });

  it("pages through more records than fit in one page", async () => {
    const records = Array.from({ length: 25 }, (_, index) => memory(`r-${index}`));
    const local = new ListSyncEndpoint();
    const remote = new ListSyncEndpoint(records);

    const outcome = await synchroniser().synchronise("conn", local, remote);

    expect(outcome.pulled).toBe(25);
    expect(local.all()).toHaveLength(25);
  });

  it("keeps per-connection cursors independent", async () => {
    const sync = synchroniser();
    const local = new ListSyncEndpoint();
    const peerA = new ListSyncEndpoint([memory("a1")]);
    const peerB = new ListSyncEndpoint([memory("b1")]);

    const first = await sync.synchronise("conn-a", local, peerA);
    const second = await sync.synchronise("conn-b", local, peerB);
    const third = await sync.synchronise("conn-a", local, peerA);

    expect(first.pulled).toBe(1);
    expect(second.pulled).toBe(1);
    // conn-a has already read a1, so its cursor is past it and nothing new is
    // pulled. What it does get is b1, which conn-b pushed out.
    expect(third.pulled).toBe(0);
    expect(third.pushed).toBe(1);
    expect(peerA.get("b1")).toBeDefined();
  });

  it("advances a cursor monotonically and never re-reads", async () => {
    const endpoint = new ListSyncEndpoint(Array.from({ length: 10 }, (_, i) => memory(`m-${i}`)));

    let cursor = 0;
    let reads = 0;
    const seen: string[] = [];
    for (;;) {
      const page = await endpoint.read(cursor, 4);
      reads += 1;
      seen.push(...page.records.map((r) => r.id));
      cursor = page.nextCursor;
      if (!page.hasMore) break;
    }

    expect(seen).toHaveLength(10);
    expect(new Set(seen).size).toBe(10);
    expect(reads).toBe(3);
  });
});

describe("sync ordering", () => {
  it("orders by timestamp then id, so a page boundary cannot skip a record", async () => {
    const same = "2026-12-01T00:00:00.000Z";
    const records = [memory("c"), memory("a"), memory("b")].map((r) => ({ ...r, updatedAt: same }));
    const endpoint = new ListSyncEndpoint(records);

    const page = await endpoint.read(0, 3);
    expect(page.records.map((r) => r.id)).toEqual(["a", "b", "c"]);
  });

  it("sorts later timestamps after earlier ones regardless of id", async () => {
    const endpoint = new ListSyncEndpoint([
      memory("zzz", { updatedAt: "2026-12-01T00:00:00.000Z" }),
      memory("aaa", { updatedAt: "2026-12-02T00:00:00.000Z" })
    ]);

    const page = await endpoint.read(0, 10);
    expect(page.records.map((r) => r.id)).toEqual(["zzz", "aaa"]);
  });
});

describe("order key", () => {
  it("is stable for the same record", () => {
    const a = memory("a");
    expect(syncOrderKey(a)).toBe(syncOrderKey(a));
  });

  it("distinguishes records, not versions of one record", () => {
    // The key marks a position in time, not an identity: two versions of one
    // record that share an updatedAt legitimately occupy the same position,
    // because the management service always moves updatedAt on an edit.
    const a = memory("a");
    const sameAgain = memory("a", { version: 2 });
    const other = memory("b");

    expect(syncOrderKey(a)).toBe(syncOrderKey(sameAgain));
    expect(syncOrderKey(a)).not.toBe(syncOrderKey(other));
  });
});
