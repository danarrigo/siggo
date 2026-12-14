import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultWorkspace, type Catalog } from "../../src/lib/model";

const sampleCatalog: Catalog = {
  competitions: [],
  sources: [],
  updatedAt: "2026-12-14T00:00:00.000Z",
};

const mocks = vi.hoisted(() => ({
  authConfigured: vi.fn(() => true),
  localPreview: vi.fn(() => false),
  currentUser: vi.fn<() => Promise<{ id: string } | null>>(async () => null),
  loadCatalog: vi.fn(async () => sampleCatalog),
  loadWorkspace: vi.fn(async () => defaultWorkspace),
  assistantConfigured: vi.fn(() => true),
}));

vi.mock("@/lib/auth", () => ({
  authConfigured: mocks.authConfigured,
  localPreview: mocks.localPreview,
}));
vi.mock("@/lib/server", () => ({
  currentUser: mocks.currentUser,
  loadCatalog: mocks.loadCatalog,
  loadWorkspace: mocks.loadWorkspace,
}));
vi.mock("@/lib/assistant-server", () => ({
  assistantConfigured: mocks.assistantConfigured,
}));
vi.mock("@/components/dashboard", () => ({
  Dashboard: (props: Record<string, unknown>) => props,
}));

import Home from "../../src/app/page";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.authConfigured.mockReturnValue(true);
  mocks.localPreview.mockReturnValue(false);
  mocks.currentUser.mockResolvedValue(null);
  mocks.loadCatalog.mockResolvedValue(sampleCatalog);
  mocks.loadWorkspace.mockResolvedValue(defaultWorkspace);
  mocks.assistantConfigured.mockReturnValue(true);
});

afterEach(() => vi.unstubAllEnvs());

describe("guest access on Home", () => {
  it("renders Dashboard in guest local mode without sign-in when auth is configured", async () => {
    const element = await Home();
    expect(element.props).toMatchObject({
      mode: "local",
      guest: true,
      canSignIn: true,
      canRefresh: false,
      assistantEnabled: false,
      initialWorkspace: defaultWorkspace,
    });
    expect(mocks.loadWorkspace).not.toHaveBeenCalled();
  });

  it("renders Dashboard in guest local mode even when auth is not configured", async () => {
    mocks.authConfigured.mockReturnValue(false);
    const element = await Home();
    expect(element.props).toMatchObject({
      mode: "local",
      guest: true,
      canSignIn: false,
      canRefresh: false,
      assistantEnabled: false,
    });
    expect(mocks.currentUser).not.toHaveBeenCalled();
  });

  it("renders Dashboard in private cloud mode when signed in", async () => {
    mocks.currentUser.mockResolvedValue({ id: "owner-1" });
    const element = await Home();
    expect(element.props).toMatchObject({
      mode: "cloud",
      guest: false,
      canSignIn: false,
      canRefresh: true,
      assistantEnabled: true,
    });
    expect(mocks.loadWorkspace).toHaveBeenCalledWith("owner-1", sampleCatalog);
  });
});
