"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createAuthClient } from "better-auth/react";
import {
  type Catalog,
  type Competition,
  type ManualCompetition,
  type Workspace,
  canonicalUrl,
  deadlineTime,
  displayDeadline,
  isActive,
} from "@/lib/model";
import { formatDate, rankCompetition } from "@/lib/ranking";
import { effortOf, matchesFormat, matchesGoal } from "@/lib/choose";
import { CompetitionCard } from "./competition-card";
import { PreferencesDialog } from "./preferences-dialog";
import { DetailDialog } from "./detail-dialog";
import { sourceState } from "./source-coverage";
import { ManualCompetitionDialog } from "./manual-competition-dialog";
import { RemindersDialog } from "./reminders-dialog";
import {
  deadlineReminders,
  isNewCompetition,
  withoutManualCompetition,
  workspaceCompetitions,
} from "@/lib/workspace";
import { competitionLibrary } from "@/lib/saved-competitions";
import { UnavailableSavedCompetition } from "./unavailable-saved-competition";
import { AskSiggo, type AssistantFocus } from "./ask-siggo";
import { ComparisonBar, ComparisonDialog } from "./comparison";
import { useClock } from "./directory/use-clock";
import { useFilters } from "./directory/use-filters";
import { useComparison } from "./directory/use-comparison";
import { useWorkspacePersistence } from "./directory/use-workspace-persistence";
import { Masthead } from "./directory/masthead";
import { DirectoryHeading } from "./directory/directory-heading";
import { SavedControls, ViewRow } from "./directory/view-controls";
import { FilterToolbar } from "./directory/filter-toolbar";
import { CompetitionResults } from "./directory/competition-results";
import { StatusToast } from "./directory/status-toast";
import { HelpMeChoose } from "./directory/help-me-choose";
import { CoverageDialog, type FeedbackAction, FeedbackDialog } from "./directory/directory-dialogs";

const authClient = createAuthClient();

export function Dashboard({
  catalog,
  initialWorkspace,
  mode,
  guest = false,
  canSignIn = false,
  canRefresh = true,
  now: serverNow,
  testData = false,
  assistantEnabled = false,
}: {
  catalog: Catalog;
  initialWorkspace: Workspace;
  mode: "local" | "cloud";
  guest?: boolean;
  canSignIn?: boolean;
  canRefresh?: boolean;
  now: number;
  testData?: boolean;
  assistantEnabled?: boolean;
}) {
  const router = useRouter();
  const now = useClock(serverNow);
  const persistence = useWorkspacePersistence({
    competitions: catalog.competitions,
    initialWorkspace,
    mode,
    now,
  });
  const { store, workspace, since, status: saveStatus, unsynced, ready } = persistence;
  const { persist, syncMessage, setSyncMessage } = persistence;
  const filters = useFilters();
  const { view, savedView, query, topics: selectedTopics, category, source, sort } = filters;
  const { effort, format, goal } = filters;
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantSession, setAssistantSession] = useState<{ key: number; focus?: AssistantFocus }>(
    { key: 0 },
  );
  const [feedbackAction, setFeedbackAction] = useState<FeedbackAction | null>(null);
  const [feedbackUndo, setFeedbackUndo] = useState<{ id: string; title: string } | null>(null);
  const undoItem =
    feedbackUndo && workspace.dismissed.includes(feedbackUndo.id) ? feedbackUndo : null;
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const [coverageOpen, setCoverageOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [manualEditor, setManualEditor] = useState<ManualCompetition | "new" | null>(null);
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const assistantTriggerRef = useRef<HTMLButtonElement>(null);
  const library = useMemo(
    () => competitionLibrary(catalog.competitions, workspace, now),
    [catalog.competitions, workspace, now],
  );
  const comparison = useComparison(library, assistantTriggerRef);
  const items = useMemo(
    () => workspaceCompetitions(catalog.competitions, workspace, now),
    [catalog.competitions, workspace, now],
  );
  const discoverableIds = new Set(items.map((item) => item.id));
  const reminders = deadlineReminders(
    library.filter((item) => isActive(item, now)),
    workspace.saved,
    now,
  );
  const updateCount = reminders.length + workspace.deadlineChanges.length;
  const currentItems = new Map(catalog.competitions.map((item) => [canonicalUrl(item.url), item]));
  const snapshotOnly = (item: (typeof library)[number]) => {
    const current = currentItems.get(canonicalUrl(item.url));
    return (
      item.source !== "manual" &&
      (!isActive(item, now) ||
        !current ||
        Date.parse(current.lastSeenAt) < Date.parse(item.lastSeenAt))
    );
  };
  const publicIds = new Set(
    catalog.competitions.filter((item) => item.source !== "manual").map((item) => item.id),
  );
  const canAsk = (item: Competition) =>
    publicIds.has(item.id) && item.id.length <= 250 && !snapshotOnly(item) && isActive(item, now);
  const matchesProgress = (id: string) =>
    filters.progress === "all" ||
    (filters.progress === "untracked"
      ? !Object.hasOwn(workspace.participationPlans, id)
      : workspace.participationPlans[id]?.stage === filters.progress);
  const newCount = items.filter((item) => isNewCompetition(item, since, now)).length;
  const ranked = useMemo(
    () => library.map((item) => ({ item, rank: rankCompetition(item, workspace, items, now) })),
    [library, items, workspace, now],
  );
  const topics = [...new Set(library.flatMap((item) => item.tags))].sort((a, b) =>
    a.localeCompare(b),
  );
  const missingFeedbackIds = workspace.dismissed.filter(
    (id) => !library.some((item) => item.id === id),
  );
  const visible = ranked
    .filter(({ item }) => {
      const active = isActive(item, now);
      if (view === "Saved") {
        if (
          !workspace.saved.includes(item.id) ||
          active === (savedView === "archive") ||
          !matchesProgress(item.id)
        )
          return false;
      } else if (view === "Less relevant") {
        if (!workspace.dismissed.includes(item.id)) return false;
      } else if (!discoverableIds.has(item.id)) return false;
      if (view === "New" && !isNewCompetition(item, since, now)) return false;
      if (category !== "All types" && item.category !== category) return false;
      if (source !== "all" && item.source !== source) return false;
      if (selectedTopics.length > 0 && !selectedTopics.some((topic) => item.tags.includes(topic)))
        return false;
      if (effort !== "any" && effortOf(item) !== effort) return false;
      if (format !== "any" && !matchesFormat(item, format)) return false;
      return [item.title, item.description, item.organizer, item.source, ...item.tags]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase().trim());
    })
    .sort(
      (a, b) =>
        (goal === "any"
          ? 0
          : Number(matchesGoal(b.item, goal)) - Number(matchesGoal(a.item, goal))) ||
        (sort === "relevance"
          ? b.rank.score - a.rank.score || a.item.title.localeCompare(b.item.title)
          : ((displayDeadline(a.item) ? deadlineTime(displayDeadline(a.item)!) : Infinity) -
              (displayDeadline(b.item) ? deadlineTime(displayDeadline(b.item)!) : Infinity)) *
              (view === "Saved" && savedView === "archive" ? -1 : 1) ||
            a.item.title.localeCompare(b.item.title)),
    );
  const selected = ranked.find(({ item }) => item.id === selectedId);
  const selectedManual = workspace.manualCompetitions.find((item) => item.id === selectedId);
  const currentSources = catalog.sources.filter((item) => item.state !== "retired");
  const liveSources = currentSources.filter(
    (item) => ["healthy", "partial"].includes(item.state) && sourceState(item, now) !== "Stale",
  ).length;
  const savedCount = new Set(workspace.saved).size;
  const archivedCount = library.filter(
    (item) => workspace.saved.includes(item.id) && !isActive(item, now),
  ).length;
  const unavailableIds = [...new Set(workspace.saved)].filter(
    (id) => !library.some((item) => item.id === id),
  );
  const unavailable =
    view === "Saved" &&
    savedView === "active" &&
    category === "All types" &&
    selectedTopics.length === 0 &&
    effort === "any" &&
    format === "any"
      ? unavailableIds.filter(
          (id) =>
            (source === "all" || id.startsWith(`${source}:`)) &&
            matchesProgress(id) &&
            `${id} ${workspace.notes[id] ?? ""}`.toLowerCase().includes(query.toLowerCase().trim()),
        )
      : [];

  function openAssistant(item?: Competition) {
    setAssistantSession((previous) =>
      previous.focus?.id === item?.id
        ? previous
        : { key: previous.key + 1, focus: item ? { id: item.id, title: item.title } : undefined },
    );
    setSelectedId(null);
    comparison.close();
    setAssistantOpen(true);
  }
  const toggleSaved = (id: string) => persistence.toggleSaved(library, id);
  const savePlan = persistence.savePlan.bind(null, library);
  function toggleDismissed(id: string) {
    if (!workspace.dismissed.includes(id)) {
      const item = library.find((item) => item.id === id);
      if (item) setFeedbackAction({ kind: "dismiss", item });
      return;
    }
    return persist((previous) => ({
      ...previous,
      dismissed: previous.dismissed.filter((item) => item !== id),
    }));
  }
  function saveManual(item: ManualCompetition) {
    const result = persistence.saveManual(items, item);
    if (typeof result === "object") {
      setSelectedId(result.duplicate);
      return true;
    }
    return result;
  }
  async function refresh() {
    setSyncing(true);
    setSyncMessage("Checking sources… Codabench can take up to four minutes.");
    try {
      await store.whenIdle();
      if (store.getSnapshot().unsynced)
        throw new Error("Sync your workspace changes before refreshing sources.");
      const response = await fetch("/api/sync", { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not refresh the catalog");
      router.refresh();
      setSyncMessage(result.message || "Sources checked. See coverage for any failures.");
    } catch (error) {
      setSyncMessage(error instanceof Error ? error.message : "Refresh failed");
    } finally {
      setSyncing(false);
    }
  }
  async function signIn() {
    try {
      const result = await authClient.signIn.social({ provider: "github", callbackURL: "/" });
      if (result.error) setSyncMessage("Could not sign in. Check GitHub OAuth and allowed email.");
    } catch {
      setSyncMessage("Sign-in is unavailable. Please try again.");
    }
  }

  return (
    <div className="directory-app">
      <a className="skip-link" href="#main">
        Skip to competitions
      </a>
      <Masthead
        testData={testData}
        mode={mode}
        guest={guest}
        canSignIn={canSignIn}
        updateCount={updateCount}
        liveSources={liveSources}
        sourceCount={currentSources.length}
        onReminders={() => setRemindersOpen(true)}
        onCoverage={() => setCoverageOpen(true)}
        onPreferences={() => setPreferencesOpen(true)}
        onSignIn={signIn}
        onSignOut={async () => {
          await authClient.signOut();
          router.refresh();
        }}
      />
      <main id="main" className="directory-main">
        <DirectoryHeading
          archive={view === "Saved" && savedView === "archive"}
          profile={workspace.profile}
          assistantTriggerRef={assistantTriggerRef}
          onAdd={() => setManualEditor("new")}
          onPreferences={() => setPreferencesOpen(true)}
          onAsk={() => openAssistant()}
        />
        {comparison.ids.length > 0 && (
          <ComparisonBar
            entries={comparison.ids.map((id) => ({
              id,
              title: library.find((item) => item.id === id)?.title ?? "Listing unavailable",
            }))}
            onRemove={comparison.toggle}
            onClear={comparison.clear}
            onCompare={comparison.openComparison}
            compareRef={comparison.triggerRef}
          />
        )}
        <section className="discovery-panel" aria-label="Competition discovery">
          <ViewRow
            filters={filters}
            savedCount={savedCount}
            newCount={newCount}
            dismissedCount={workspace.dismissed.length}
            canRefresh={canRefresh}
            syncing={syncing}
            onRefresh={refresh}
          />
          {view === "New" && (
            <div className="new-listings-summary">
              <p>Discovered since your previous visit. Your first visit establishes a baseline.</p>
              {newCount > 0 && <button onClick={() => store.markSeen()}>Mark all seen</button>}
            </div>
          )}
          {workspace.trackingLimited && (
            <p className="tracking-warning" role="alert">
              Saved-list tracking has reached the workspace limit. Remove saved entries, shorten
              notes or tasks, or remove an unused plan to resume it. Existing private content is
              kept.
            </p>
          )}
          {view === "Saved" && (
            <SavedControls
              filters={filters}
              savedCount={savedCount}
              archivedCount={archivedCount}
            />
          )}
          <FilterToolbar
            filters={filters}
            ready={ready}
            sources={currentSources}
            topics={topics}
            resultCount={visible.length + unavailable.length}
            onHelp={() => setPickerOpen(true)}
          />
          {workspace.dismissed.length > 0 && (
            <div className="feedback-toolbar">
              <span>{workspace.dismissed.length} marked less relevant</span>
              <button disabled={!ready} onClick={() => setFeedbackAction({ kind: "reset" })}>
                Reset relevance feedback
              </button>
            </div>
          )}
          <CompetitionResults
            filters={filters}
            visibleCount={visible.length}
            catalogEmpty={!items.length}
            missingFeedbackIds={missingFeedbackIds}
            onRestoreFeedback={toggleDismissed}
            onCoverage={() => setCoverageOpen(true)}
            cards={visible.slice(0, filters.limit).map(({ item }, index) => (
              <CompetitionCard
                key={item.id}
                item={item}
                saved={workspace.saved.includes(item.id)}
                dismissed={workspace.dismissed.includes(item.id)}
                now={now}
                eagerArtwork={index < 4}
                isNew={isNewCompetition(item, since, now)}
                hasNote={Boolean(workspace.notes[item.id])}
                snapshot={snapshotOnly(item)}
                plan={workspace.participationPlans[item.id]}
                compared={comparison.includes(item.id)}
                compareDisabled={comparison.disabled(item.id)}
                onCompare={() => comparison.toggle(item.id)}
                onSave={() => toggleSaved(item.id)}
                onDismiss={() => toggleDismissed(item.id)}
                onTopic={filters.addTopic}
                onOpen={() => setSelectedId(item.id)}
              />
            ))}
            unavailable={unavailable.map((id) => (
              <UnavailableSavedCompetition
                key={id}
                id={id}
                note={workspace.notes[id] ?? ""}
                plan={workspace.participationPlans[id]}
                onSavePlan={(plan) => savePlan(id, plan)}
                onSaveNote={(note) => persistence.saveNote(id, note)}
                onUnsave={() =>
                  persist((previous) => ({
                    ...previous,
                    saved: previous.saved.filter((value) => value !== id),
                  }))
                }
              />
            ))}
          />
        </section>
        <footer className="page-footer">
          <p>
            Check the official rules before entering. Recommendations do not verify eligibility.
          </p>
          <p>
            Updated <time dateTime={catalog.updatedAt}>{formatDate(catalog.updatedAt, true)}</time>
          </p>
          <span>
            {mode === "local"
              ? guest
                ? "Guest mode: preferences and saved items stay in this browser."
                : "Local preview: preferences and saved items stay in this browser."
              : "Preferences and saved items are synced across your devices."}
          </span>
        </footer>
      </main>
      {(saveStatus || syncMessage || undoItem) && (
        <StatusToast
          syncing={syncing}
          unsynced={unsynced}
          message={
            unsynced
              ? saveStatus
              : undoItem
                ? `Marked less relevant: ${undoItem.title}`
                : syncMessage || saveStatus
          }
          onUndo={
            undoItem
              ? () => {
                  if (toggleDismissed(undoItem.id)) setFeedbackUndo(null);
                }
              : undefined
          }
          onRetry={() => store.retry()}
          onDismiss={() => {
            store.dismissStatus();
            setSyncMessage("");
            setFeedbackUndo(null);
          }}
        />
      )}
      <AskSiggo
        key={assistantSession.key}
        open={assistantOpen}
        onOpenChange={setAssistantOpen}
        enabled={assistantEnabled}
        focus={assistantSession.focus}
        onGeneralChat={() => openAssistant()}
        returnFocus={assistantTriggerRef}
      />
      {comparison.open && (
        <ComparisonDialog
          items={comparison.items}
          snapshotIds={new Set(comparison.items.filter(snapshotOnly).map((item) => item.id))}
          now={now}
          onRemove={comparison.toggle}
          onClose={comparison.close}
          onAsk={openAssistant}
          canAsk={canAsk}
          returnFocus={comparison.returnFocus}
        />
      )}
      {feedbackAction && (
        <FeedbackDialog
          action={feedbackAction}
          onCancel={() => setFeedbackAction(null)}
          onConfirm={() => {
            const saved = persist((previous) => ({
              ...previous,
              dismissed:
                feedbackAction.kind === "reset"
                  ? []
                  : [...new Set([...previous.dismissed, feedbackAction.item.id])],
            }));
            if (saved) {
              setFeedbackUndo(
                feedbackAction.kind === "dismiss"
                  ? { id: feedbackAction.item.id, title: feedbackAction.item.title }
                  : null,
              );
              setFeedbackAction(null);
            }
          }}
        />
      )}
      {preferencesOpen && (
        <PreferencesDialog
          open
          onOpenChange={setPreferencesOpen}
          profile={workspace.profile}
          onApply={(profile) => {
            persist((previous) => ({ ...previous, profile }));
          }}
        />
      )}
      {selected && (
        <DetailDialog
          key={selected.item.id}
          item={selected.item}
          rank={selected.rank}
          profile={workspace.profile}
          saved={workspace.saved.includes(selected.item.id)}
          note={workspace.notes[selected.item.id] ?? ""}
          snapshot={snapshotOnly(selected.item)}
          archived={!isActive(selected.item, now)}
          plan={workspace.participationPlans[selected.item.id]}
          onSavePlan={(plan) => savePlan(selected.item.id, plan)}
          compared={comparison.includes(selected.item.id)}
          compareDisabled={comparison.disabled(selected.item.id)}
          onCompare={() => comparison.toggle(selected.item.id)}
          onAsk={canAsk(selected.item) ? () => openAssistant(selected.item) : undefined}
          onSave={() => toggleSaved(selected.item.id)}
          onSaveNote={(note) => persistence.saveNote(selected.item.id, note)}
          onEdit={
            selectedManual
              ? () => {
                  setSelectedId(null);
                  setManualEditor(selectedManual);
                }
              : undefined
          }
          onClose={() => setSelectedId(null)}
        />
      )}
      {manualEditor && (
        <ManualCompetitionDialog
          entries={workspace.manualCompetitions}
          initialEntry={manualEditor === "new" ? undefined : manualEditor}
          onSave={saveManual}
          onDelete={(id) => persist((previous) => withoutManualCompetition(previous, id))}
          onClose={() => setManualEditor(null)}
        />
      )}
      {remindersOpen && (
        <RemindersDialog
          reminders={reminders}
          changes={workspace.deadlineChanges}
          competitions={library}
          snapshotIds={new Set(library.filter(snapshotOnly).map((item) => item.id))}
          onAcknowledge={(ids) => store.acknowledgeChanges(ids)}
          onClose={() => setRemindersOpen(false)}
          onOpen={(id) => {
            setRemindersOpen(false);
            setSelectedId(id);
          }}
        />
      )}
      {pickerOpen && (
        <HelpMeChoose
          initial={{
            time: effort,
            format,
            goal: goal === "any" ? null : goal,
          }}
          active={effort !== "any" || format !== "any" || goal !== "any"}
          onApply={(answers) => {
            filters.applyPicker(answers);
            setPickerOpen(false);
          }}
          onReset={() => {
            filters.resetPicker();
            setPickerOpen(false);
          }}
          onClose={() => setPickerOpen(false)}
        />
      )}
      {coverageOpen && (
        <CoverageDialog sources={catalog.sources} now={now} onOpenChange={setCoverageOpen} />
      )}
    </div>
  );
}
