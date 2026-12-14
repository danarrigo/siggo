import { Dashboard } from "@/components/dashboard";
import { authConfigured, localPreview } from "@/lib/auth";
import { defaultWorkspace } from "@/lib/model";
import { assistantConfigured } from "@/lib/assistant-server";
import { currentUser, loadCatalog, loadWorkspace } from "@/lib/server";

export const dynamic = "force-dynamic";
export const maxDuration = 300;
export default async function Home() {
  const preview = localPreview();
  const authReady = authConfigured();
  const user = authReady ? await currentUser() : null;
  const catalog = await loadCatalog();
  const workspace = user ? await loadWorkspace(user.id, catalog) : defaultWorkspace;
  // eslint-disable-next-line react-hooks/purity -- Dynamic RSC takes one request-time snapshot, not a client render-time clock.
  const now = Date.now();
  return (
    <Dashboard
      catalog={{
        competitions: catalog.competitions,
        sources: catalog.sources,
        updatedAt: catalog.updatedAt,
      }}
      initialWorkspace={workspace}
      mode={user ? "cloud" : "local"}
      guest={!user && !preview}
      canSignIn={authReady && !user}
      canRefresh={Boolean(user) || preview}
      now={now}
      testData={preview && process.env.SIGNAL_E2E === "1"}
      assistantEnabled={user ? assistantConfigured() : preview && process.env.SIGNAL_E2E === "1"}
    />
  );
}
