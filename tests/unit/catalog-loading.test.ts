import { beforeEach, expect, it, vi } from "vitest";
import { type Catalog, type SourceStatus } from "../../src/lib/model";
import { savedCompetition } from "../fixtures/saved-competition";

const dependencies = vi.hoisted(() => ({
  getDb: vi.fn(),
  collectCatalog: vi.fn(),
  authConfigured: vi.fn(),
  localPreview: vi.fn(),
  cacheCalls: [] as { keys: string[]; options: { tags?: string[] } }[],
}));
vi.mock("../../src/db", () => ({ getDb: dependencies.getDb }));
vi.mock("../../src/lib/sources", () => ({
  collectCatalog: dependencies.collectCatalog,
  kaggleConfigured: () => false,
  rememberPublicCatalog: vi.fn(),
  sourceDefinitions: [{ id: "evalai" }, { id: "kaggle" }],
}));
vi.mock("../../src/lib/auth", () => ({
  authConfigured: dependencies.authConfigured,
  localPreview: dependencies.localPreview,
  allowedEmail: () => true,
  getAuth: vi.fn(),
}));
vi.mock("next/headers", () => ({ headers: vi.fn() }));
vi.mock("next/cache", () => ({
  unstable_cache: (task: () => Promise<unknown>, keys: string[], options: { tags?: string[] }) => {
    dependencies.cacheCalls.push({ keys, options });
    return task;
  },
}));
const { loadCatalog } = await import("../../src/lib/server");

const status = (id: SourceStatus["id"]): SourceStatus => ({
  id,
  name: id,
  url: `https://${id}.example`,
  state: "healthy",
  count: 1,
  checkedAt: null,
  lastSuccessAt: null,
  note: "",
});
let stored: Catalog | null;
let reads: number;

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "postgres://example");
  dependencies.authConfigured.mockReturnValue(true);
  dependencies.localPreview.mockReturnValue(false);
  dependencies.collectCatalog.mockReset();
  dependencies.collectCatalog.mockResolvedValue({
    competitions: [],
    sources: [status("evalai"), status("kaggle")],
    updatedAt: "2026-12-01T00:00:00Z",
  });
  reads = 0;
  stored = {
    competitions: [savedCompetition, { ...savedCompetition, id: "codalab:old", source: "codalab" }],
    sources: [status("evalai"), status("codalab")],
    updatedAt: "2026-12-01T00:00:00Z",
    codabench: { checks: {} },
  };
  dependencies.getDb.mockReturnValue({
    select: () => ({
      from: () => ({
        where: async () => {
          reads++;
          return stored ? [{ data: structuredClone(stored) }] : [];
        },
      }),
    }),
    insert: () => {
      throw new Error("Page loads must not write the catalog");
    },
  });
});

it("serves a stored snapshot that lacks a source without collecting or writing", async () => {
  const catalog = await loadCatalog();
  expect(dependencies.collectCatalog).not.toHaveBeenCalled();
  expect(reads).toBe(1);
  expect(catalog.sources.map((source) => source.id)).toEqual(["evalai"]);
  expect(catalog.competitions.map((item) => item.id)).toEqual([savedCompetition.id]);
  expect(catalog).not.toHaveProperty("codabench");
});

it("falls back to the cached public collection when no snapshot exists", async () => {
  stored = null;
  const catalog = await loadCatalog();
  expect(dependencies.collectCatalog).toHaveBeenCalledTimes(1);
  expect(catalog.sources.map((source) => source.id)).toEqual(["evalai", "kaggle"]);
});

it("caches the snapshot read under the catalog tag invalidated by sync", () => {
  const snapshotCache = dependencies.cacheCalls.find((call) =>
    call.keys.includes("catalog-snapshot"),
  );
  expect(snapshotCache?.options.tags).toEqual(["catalog"]);
});

it("uses the public cached path without a configured database", async () => {
  vi.stubEnv("DATABASE_URL", "");
  await loadCatalog();
  expect(reads).toBe(0);
  expect(dependencies.collectCatalog).toHaveBeenCalledTimes(1);
});

it("sends the client only the catalog fields the dashboard uses", async () => {
  const { clientCatalog } = await import("../../src/lib/model");
  const full: Catalog = {
    competitions: [savedCompetition],
    sources: [{ ...status("evalai"), retryAt: "2026-12-02T00:00:00Z" }],
    updatedAt: "2026-12-01T00:00:00Z",
    codabench: { checks: {} },
  };
  const client = clientCatalog(full);
  expect(Object.keys(client).sort()).toEqual(["competitions", "sources", "updatedAt"]);
  expect(client.sources[0]).not.toHaveProperty("retryAt");
  expect(client.sources[0]).toMatchObject({ id: "evalai", note: "", count: 1 });
  expect(client.competitions[0]).toEqual(savedCompetition);
});
