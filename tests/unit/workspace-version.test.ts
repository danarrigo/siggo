import { beforeEach, expect, it, vi } from "vitest";
import { type SQL } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-http";
import { workspaces } from "../../src/db/schema";
import { defaultWorkspace } from "../../src/lib/model";

const dependencies = vi.hoisted(() => ({ getDb: vi.fn() }));
vi.mock("../../src/db", () => ({ getDb: dependencies.getDb }));
vi.mock("../../src/lib/sources", () => ({
  sourceDefinitions: [{ id: "evalai" }],
  collectCatalog: vi.fn(),
  kaggleConfigured: () => false,
  rememberPublicCatalog: vi.fn(),
}));
vi.mock("next/headers", () => ({ headers: vi.fn() }));
vi.mock("next/cache", () => ({ unstable_cache: vi.fn() }));
import { markWorkspaceVisited, reserveAssistantRequest, saveWorkspace } from "../../src/lib/server";

const db = drizzle.mock();
type Conflict = Parameters<
  ReturnType<ReturnType<typeof db.insert<typeof workspaces>>["values"]>["onConflictDoUpdate"]
>[0];
let statements: string[];
const bump = '"version" = "workspace"."version" + 1';

beforeEach(() => {
  statements = [];
  dependencies.getDb.mockReturnValue({
    select: () => ({
      from: () => ({
        where: async () => [
          { userId: "owner", data: structuredClone(defaultWorkspace), version: 7 },
        ],
      }),
    }),
    update: () => ({
      set: (values: Record<string, unknown>) => ({
        where: (predicate: SQL) => ({
          returning: async () => {
            const query = db.update(workspaces).set(values).where(predicate).toSQL();
            statements.push(`${query.sql} ${JSON.stringify(query.params)}`);
            return [{ userId: "owner" }];
          },
        }),
      }),
    }),
    insert: () => ({
      values: (values: { userId: string; data: SQL }) => ({
        onConflictDoUpdate: (options: Conflict) => ({
          returning: async () => {
            statements.push(
              db.insert(workspaces).values(values).onConflictDoUpdate(options).toSQL().sql,
            );
            return [{ userId: "owner", data: { lastVisitedAt: "2026-12-01T00:00:00.000Z" } }];
          },
        }),
      }),
    }),
  });
});

it("compares the stored version instead of the whole JSONB document and increments it", async () => {
  await saveWorkspace("owner", { ...defaultWorkspace, notes: { a: "note" } }, ["notes"]);
  expect(statements).toHaveLength(1);
  expect(statements[0]).toContain(bump);
  expect(statements[0]).toMatch(
    /where \("workspace"\."user_id" = \$\d+ and "workspace"\."version" = \$\d+\)/,
  );
  expect(statements[0]).not.toContain("::jsonb");
  expect(statements[0]).toContain('"owner",7');
});

it("bumps the version when reserving an assistant request", async () => {
  await reserveAssistantRequest("owner");
  expect(statements[0]).toContain("on conflict");
  expect(statements[0]).toContain(bump);
});

it("bumps the version when recording a visit", async () => {
  await markWorkspaceVisited("owner");
  expect(statements[0]).toContain("on conflict");
  expect(statements[0]).toContain(bump);
});
