import { expect, it, vi } from "vitest";
import { type SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { catalogSnapshots } from "../../src/db/schema";
import { type Catalog, defaultWorkspace } from "../../src/lib/model";
import { toggleSavedCompetition } from "../../src/lib/saved-competitions";
import { savedCompetition as item } from "../fixtures/saved-competition";

const dependencies = vi.hoisted(() => ({ getDb: vi.fn(), collectCatalog: vi.fn() }));
vi.mock("../../src/db", () => ({ getDb: dependencies.getDb }));
vi.mock("../../src/lib/sources", () => ({
  collectCatalog: dependencies.collectCatalog,
  kaggleConfigured: () => false,
  rememberPublicCatalog: vi.fn(),
  sourceDefinitions: [{ id: "evalai" }],
}));
vi.mock("next/headers", () => ({ headers: vi.fn() }));
vi.mock("next/cache", () => ({ unstable_cache: vi.fn() }));
import { refreshCatalog } from "../../src/lib/server";

const dialect = new PgDialect();
const tick = () => new Promise((resolve) => setTimeout(resolve, 2));

it("reconciles saved workspaces with bounded concurrency and survives one user's failure", async () => {
  const users = Array.from({ length: 30 }, (_, index) => `user-${index}`);
  const fresh: Catalog = {
    competitions: [{ ...item, submissionEndsAt: "2026-11-20" }],
    sources: [],
    updatedAt: "2026-11-02T00:00:00Z",
  };
  dependencies.collectCatalog.mockResolvedValue(fresh);
  const written = new Set<string>();
  let running = 0;
  let peak = 0;
  let published: Catalog | null = null;
  dependencies.getDb.mockReturnValue({
    select: () => ({
      from: (table: unknown) => ({
        where: async (predicate: SQL) => {
          if (table === catalogSnapshots) return [];
          const [userId] = dialect.sqlToQuery(predicate).params as string[];
          if (!userId) return users.map((id) => ({ userId: id }));
          return [
            {
              userId,
              data: toggleSavedCompetition(structuredClone(defaultWorkspace), item),
              version: 0,
            },
          ];
        },
      }),
    }),
    update: () => ({
      set: () => ({
        where: (predicate: SQL) => ({
          returning: async () => {
            const [userId] = dialect.sqlToQuery(predicate).params as string[];
            running++;
            peak = Math.max(peak, running);
            await tick();
            running--;
            if (userId === "user-3") throw new Error("Storage unavailable");
            written.add(userId);
            return [{ userId }];
          },
        }),
      }),
    }),
    insert: () => ({
      values: (values: { data: Catalog }) => ({
        onConflictDoUpdate: async () => {
          published = values.data;
        },
      }),
    }),
  });
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  await expect(refreshCatalog()).resolves.toBe(fresh);
  expect(peak).toBeLessThanOrEqual(8);
  expect(peak).toBeGreaterThan(1);
  expect(written.size).toBe(29);
  expect(written.has("user-3")).toBe(false);
  expect(published).toBe(fresh);
  expect(error).toHaveBeenCalledWith(expect.stringContaining("failed for 1 of 30 workspaces"));
});
