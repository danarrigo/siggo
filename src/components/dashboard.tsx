"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createAuthClient } from "better-auth/react";
import {
  ArrowUpRight,
  Bell,
  Check,
  ChevronDown,
  Loader2,
  LogIn,
  LogOut,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  type Catalog,
  type Competition,
  type ParticipationPlan,
  participationStages,
  type ManualCompetition,
  type Workspace,
  canonicalUrl,
  categories,
  deadlineTime,
  displayDeadline,
  isActive,
} from "@/lib/model";
import { formatDate, rankCompetition } from "@/lib/ranking";
import { CompetitionCard } from "./competition-card";
import { TopicFilter } from "./topic-filter";
import { PreferencesDialog } from "./preferences-dialog";
import { DetailDialog } from "./detail-dialog";
import { SourceCoverage, sourceState } from "./source-coverage";
import { ManualCompetitionDialog } from "./manual-competition-dialog";
import { RemindersDialog } from "./reminders-dialog";
import { createWorkspaceStore } from "@/lib/workspace-store";
import {
  deadlineReminders,
  isNewCompetition,
  withoutManualCompetition,
  withParticipationPlan,
  workspaceCompetitions,
} from "@/lib/workspace";
import { competitionLibrary, toggleSavedCompetition } from "@/lib/saved-competitions";
import { UnavailableSavedCompetition } from "./unavailable-saved-competition";
import { AskSiggo, type AssistantFocus } from "./ask-siggo";
import { ComparisonBar, ComparisonDialog, comparisonLimit } from "./comparison";

const authClient = createAuthClient();
type View = "For you" | "All competitions" | "Saved" | "New" | "Less relevant";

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
  const [clientNow, setClientNow] = useState(serverNow);
  const now = Math.max(serverNow, clientNow);
  useEffect(() => {
    const tick = () => setClientNow(Date.now());
    const timer = window.setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  const [store] = useState(() =>
    createWorkspaceStore(initialWorkspace, mode, now, catalog.competitions),
  );
  useEffect(
    () => store.synchronize(catalog.competitions, initialWorkspace),
    [store, catalog.competitions, initialWorkspace],
  );
  const {
    workspace,
    since,
    status: saveStatus,
    unsynced,
    ready,
  } = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  const [view, setView] = useState<View>("For you");
  const [savedView, setSavedView] = useState<"active" | "archive">("active");
  const [query, setQuery] = useState("");
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [category, setCategory] = useState("All types");
  const [source, setSource] = useState("all");
  const [sort, setSort] = useState("relevance");
  const [limit, setLimit] = useState(18);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantSession, setAssistantSession] = useState<{ key: number; focus?: AssistantFocus }>(
    { key: 0 },
  );
  const [comparisonIds, setComparisonIds] = useState<string[]>([]);
  const [comparisonOpen, setComparisonOpen] = useState(false);
  const [progressFilter, setProgressFilter] = useState("all");
  const [feedbackAction, setFeedbackAction] = useState<
    { kind: "dismiss"; item: Competition } | { kind: "reset" } | null
  >(null);
  const [feedbackUndo, setFeedbackUndo] = useState<{ id: string; title: string } | null>(null);
  const undoItem =
    feedbackUndo && workspace.dismissed.includes(feedbackUndo.id) ? feedbackUndo : null;
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const [coverageOpen, setCoverageOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [manualEditor, setManualEditor] = useState<ManualCompetition | "new" | null>(null);
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [syncMessage, setSyncMessage] = useState("");
  const [syncing, setSyncing] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const assistantTriggerRef = useRef<HTMLButtonElement>(null);
  const compareTriggerRef = useRef<HTMLButtonElement>(null);
  const comparisonReturnFocusRef = useRef<HTMLElement | null>(null);
  const library = useMemo(
    () => competitionLibrary(catalog.competitions, workspace, now),
    [catalog.competitions, workspace, now],
  );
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
  const comparisonItems = comparisonIds.flatMap((id) => {
    const item = library.find((item) => item.id === id);
    return item ? [item] : [];
  });
  const matchesProgress = (id: string) =>
    progressFilter === "all" ||
    (progressFilter === "untracked"
      ? !Object.hasOwn(workspace.participationPlans, id)
      : workspace.participationPlans[id]?.stage === progressFilter);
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
      return [item.title, item.description, item.organizer, item.source, ...item.tags]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase().trim());
    })
    .sort((a, b) =>
      sort === "relevance"
        ? b.rank.score - a.rank.score || a.item.title.localeCompare(b.item.title)
        : ((displayDeadline(a.item) ? deadlineTime(displayDeadline(a.item)!) : Infinity) -
            (displayDeadline(b.item) ? deadlineTime(displayDeadline(b.item)!) : Infinity)) *
            (view === "Saved" && savedView === "archive" ? -1 : 1) ||
          a.item.title.localeCompare(b.item.title),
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
    selectedTopics.length === 0
      ? unavailableIds.filter(
          (id) =>
            (source === "all" || id.startsWith(`${source}:`)) &&
            matchesProgress(id) &&
            `${id} ${workspace.notes[id] ?? ""}`.toLowerCase().includes(query.toLowerCase().trim()),
        )
      : [];
  const hasFilters =
    query ||
    category !== "All types" ||
    source !== "all" ||
    selectedTopics.length > 0 ||
    (view === "Saved" && progressFilter !== "all");

  function openAssistant(item?: Competition) {
    setAssistantSession((previous) =>
      previous.focus?.id === item?.id
        ? previous
        : { key: previous.key + 1, focus: item ? { id: item.id, title: item.title } : undefined },
    );
    setSelectedId(null);
    setComparisonOpen(false);
    setAssistantOpen(true);
  }
  function toggleComparison(id: string) {
    const next = comparisonIds.includes(id)
      ? comparisonIds.filter((other) => other !== id)
      : [...comparisonIds, id];
    if (next.length > comparisonLimit) return;
    // Choose the fallback before React disables the comparison trigger during unmount.
    if (next.length < 2) comparisonReturnFocusRef.current = assistantTriggerRef.current;
    setComparisonIds(next);
    if (next.length < 2) setComparisonOpen(false);
  }
  function savePlan(id: string, plan: ParticipationPlan | null) {
    return persist((previous) =>
      withParticipationPlan(
        previous,
        id,
        plan,
        library.find((item) => item.id === id),
      ),
    );
  }

  function changeView(next: View) {
    setView(next);
    setLimit(18);
    setSort(
      next === "All competitions" || (next === "Saved" && savedView === "archive")
        ? "deadline"
        : "relevance",
    );
  }
  function persist(change: (previous: Workspace) => Workspace) {
    setSyncMessage("");
    return store.update(change);
  }
  function toggleSaved(id: string) {
    const item = library.find((item) => item.id === id);
    if (item) persist((previous) => toggleSavedCompetition(previous, item));
  }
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
  function saveNote(id: string, note: string) {
    return persist((previous) => {
      const notes = { ...previous.notes };
      if (note.trim()) notes[id] = note;
      else delete notes[id];
      return { ...previous, notes };
    });
  }
  function saveManual(item: ManualCompetition) {
    const duplicate = items.find(
      (other) => other.id !== item.id && canonicalUrl(other.url) === canonicalUrl(item.url),
    );
    if (duplicate) {
      if (workspace.manualCompetitions.some((other) => other.id === item.id)) {
        setSyncMessage(
          "That link is already listed. Keep a distinct URL for this personal listing.",
        );
        return false;
      }
      if (
        !persist((previous) => ({
          ...previous,
          saved: [...new Set([...previous.saved, duplicate.id])],
        }))
      )
        return false;
      setSelectedId(duplicate.id);
      setSyncMessage("That link is already listed. Saved the existing competition instead.");
      return true;
    }
    return persist((previous) => ({
      ...previous,
      manualCompetitions: [
        ...previous.manualCompetitions.filter((other) => other.id !== item.id),
        item,
      ],
      saved: [...new Set([...previous.saved, item.id])],
    }));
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
  function clearFilters() {
    setQuery("");
    setSelectedTopics([]);
    setCategory("All types");
    setSource("all");
    setProgressFilter("all");
    setLimit(18);
  }

  return (
    <div className="directory-app">
      <a className="skip-link" href="#main">
        Skip to competitions
      </a>
      <header className="masthead">
        <div className="masthead-inner">
          <Link href="/" className="brand" aria-label="Siggo home">
            siggo
            <span className="brand-rule" aria-hidden="true" />
          </Link>
          <span className="masthead-description">Competition index</span>
          <div className="masthead-actions">
            <span className={`workspace-mode ${testData ? "test-mode" : ""}`}>
              {testData
                ? "Test data"
                : mode === "local"
                  ? guest
                    ? "Guest"
                    : "Local preview"
                  : "Private"}
            </span>
            <button
              className="reminders-trigger"
              aria-label={`View deadline reminders and updates${updateCount ? ` (${updateCount})` : ""}`}
              onClick={() => setRemindersOpen(true)}
            >
              <Bell size={17} />
              {updateCount > 0 && <span>{updateCount}</span>}
            </button>
            <button
              onClick={() => setCoverageOpen(true)}
              aria-label="View source coverage"
              className="header-button"
            >
              Sources{" "}
              <span>
                {liveSources}/{currentSources.length}
              </span>
            </button>
            <button
              onClick={() => setPreferencesOpen(true)}
              aria-label="Open preferences"
              className="header-button preferences-button"
            >
              <Settings2 size={16} className="preference-icon" />
              <span className="preferences-label">Preferences</span>
            </button>
            {canSignIn && mode === "local" && (
              <button
                className="header-button"
                aria-label="Sign in"
                onClick={async () => {
                  try {
                    const result = await authClient.signIn.social({
                      provider: "github",
                      callbackURL: "/",
                    });
                    if (result.error)
                      setSyncMessage("Could not sign in. Check GitHub OAuth and allowed email.");
                  } catch {
                    setSyncMessage("Sign-in is unavailable. Please try again.");
                  }
                }}
              >
                <LogIn size={15} />
                <span>Sign in</span>
              </button>
            )}
            {mode === "cloud" && (
              <button
                className="header-icon"
                aria-label="Sign out"
                onClick={async () => {
                  await authClient.signOut();
                  router.refresh();
                }}
              >
                <LogOut size={16} />
              </button>
            )}
          </div>
        </div>
      </header>
      <main id="main" className="directory-main">
        <section className="directory-heading">
          <div>
            <div className="heading-title">
              <h1>
                <span className="text-highlight">Competitions</span>
              </h1>
              <Button
                variant="outline"
                className="add-competition"
                aria-label="Add competition"
                onClick={() => setManualEditor("new")}
              >
                <Plus size={15} />
                <span>Add</span>
              </Button>
            </div>
            <p className="directory-intro">
              {view === "Saved" && savedView === "archive"
                ? "Ended saved competitions, with your notes and plans kept."
                : "Active and upcoming, across your connected sources."}
            </p>
          </div>
          <div className="directory-heading-actions">
            <div className="profile-summary">
              <span>
                {workspace.profile.country}
                {workspace.profile.student ? " / Student" : ""}
              </span>
              <button onClick={() => setPreferencesOpen(true)} aria-label="Edit interests">
                {workspace.profile.interests.length
                  ? workspace.profile.interests.slice(0, 3).join(" · ")
                  : "Set your interests"}
                <ArrowUpRight size={13} />
              </button>
            </div>
            <button
              ref={assistantTriggerRef}
              className="assistant-trigger"
              aria-label="Ask Siggo"
              onClick={() => openAssistant()}
            >
              <MessageCircle size={16} />
              <span>Ask Siggo</span>
            </button>
          </div>
        </section>
        {comparisonIds.length > 0 && (
          <ComparisonBar
            entries={comparisonIds.map((id) => ({
              id,
              title: library.find((item) => item.id === id)?.title ?? "Listing unavailable",
            }))}
            onRemove={toggleComparison}
            onClear={() => {
              setComparisonIds([]);
              setComparisonOpen(false);
            }}
            onCompare={() => {
              comparisonReturnFocusRef.current = compareTriggerRef.current;
              setComparisonOpen(true);
            }}
            compareRef={compareTriggerRef}
          />
        )}
        <section className="discovery-panel" aria-label="Competition discovery">
          <div className="view-row">
            <nav className="view-tabs" aria-label="Catalog view">
              {(["For you", "All competitions", "Saved", "New", "Less relevant"] as const).map(
                (tab) => (
                  <button
                    key={tab}
                    aria-current={view === tab ? "page" : undefined}
                    className={view === tab ? "active" : ""}
                    onClick={() => changeView(tab)}
                  >
                    {tab}
                    {tab === "Saved" && <span>{savedCount}</span>}
                    {tab === "New" && <span>{newCount}</span>}
                    {tab === "Less relevant" && <span>{workspace.dismissed.length}</span>}
                  </button>
                ),
              )}
            </nav>
            {canRefresh && (
              <button
                className="refresh-button"
                onClick={refresh}
                disabled={syncing}
                aria-label="Refresh sources"
              >
                <RefreshCw size={14} className={syncing ? "spin" : ""} />
                <span>{syncing ? "Checking…" : "Refresh"}</span>
              </button>
            )}
          </div>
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
            <div className="saved-view-controls" role="group" aria-label="Saved competition status">
              {(["active", "archive"] as const).map((tab) => (
                <button
                  key={tab}
                  aria-pressed={savedView === tab}
                  onClick={() => {
                    setSavedView(tab);
                    setSort(tab === "archive" ? "deadline" : "relevance");
                    setLimit(18);
                  }}
                >
                  {tab === "active" ? "Current" : "Archive"}{" "}
                  <span>{tab === "active" ? savedCount - archivedCount : archivedCount}</span>
                </button>
              ))}
              <p>
                {savedView === "archive"
                  ? "Ended listings stay here with notes and plans."
                  : "A missing listing is not assumed ended."}
              </p>
            </div>
          )}
          {view === "Saved" && (
            <label className="progress-filter">
              Participation progress
              <select
                aria-label="Filter saved by progress"
                value={progressFilter}
                onChange={(event) => {
                  setProgressFilter(event.target.value);
                  setLimit(18);
                }}
              >
                <option value="all">All progress</option>
                <option value="untracked">Not tracking</option>
                {participationStages.map((stage) => (
                  <option key={stage}>{stage}</option>
                ))}
              </select>
            </label>
          )}
          <div className="filter-toolbar">
            <div className="search-row">
              <Search size={17} />
              <input
                ref={searchRef}
                aria-label="Search competitions"
                disabled={!ready}
                placeholder="Search title, topic, or organizer"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setLimit(18);
                }}
              />
              {query && (
                <button
                  aria-label="Clear search"
                  onClick={() => {
                    setQuery("");
                    searchRef.current?.focus();
                  }}
                >
                  <X size={15} />
                </button>
              )}
            </div>
            <label className="select-filter">
              <span className="sr-only">Filter by source</span>
              <select
                value={source}
                disabled={!ready}
                onChange={(event) => {
                  setSource(event.target.value);
                  setLimit(18);
                }}
              >
                <option value="all">All sources</option>
                <option value="manual">Added by you</option>
                {currentSources
                  .filter((item) => item.state !== "manual")
                  .map((item) => (
                    <option value={item.id} key={item.id}>
                      {item.name}
                    </option>
                  ))}
              </select>
            </label>
            <TopicFilter
              topics={topics}
              selected={selectedTopics}
              disabled={!ready || topics.length === 0}
              onChange={(topics) => {
                setSelectedTopics(topics);
                setLimit(18);
              }}
            />
            <label className="select-filter sort-filter">
              <span className="sr-only">Sort opportunities</span>
              <select
                disabled={!ready}
                value={sort}
                onChange={(event) => setSort(event.target.value)}
              >
                <option value="relevance">Relevance</option>
                <option value="deadline">
                  {view === "Saved" && savedView === "archive" ? "Recently ended" : "Nearest date"}
                </option>
              </select>
            </label>
          </div>
          {selectedTopics.length > 0 && (
            <div className="selected-topics" role="group" aria-label="Selected topics">
              {selectedTopics.map((topic) => (
                <button
                  key={topic}
                  aria-label={`Remove topic: ${topic}`}
                  onClick={() => {
                    setSelectedTopics((previous) => previous.filter((value) => value !== topic));
                    setLimit(18);
                  }}
                >
                  {topic}
                  <X size={12} aria-hidden="true" />
                </button>
              ))}
            </div>
          )}
          <div className="results-heading">
            <div className="category-filters" aria-label="Competition type">
              {["All types", ...categories].map((type) => (
                <button
                  key={type}
                  aria-pressed={category === type}
                  className={category === type ? "selected" : ""}
                  onClick={() => {
                    setCategory(type);
                    setLimit(18);
                  }}
                >
                  {type === "ML / Data science"
                    ? "ML / Data"
                    : type === "Research challenge"
                      ? "Research"
                      : type === "Hackathon"
                        ? "Hackathons"
                        : type}
                </button>
              ))}
            </div>
            <p className="results-count" aria-live="polite">
              <strong>{visible.length + unavailable.length}</strong>{" "}
              {view === "Saved"
                ? savedView === "archive"
                  ? "archived"
                  : "saved"
                : visible.length === 1
                  ? "competition"
                  : "competitions"}
            </p>
          </div>
          {hasFilters && (
            <div className="active-filters">
              <button onClick={clearFilters}>Clear filters</button>
            </div>
          )}
          {workspace.dismissed.length > 0 && (
            <div className="feedback-toolbar">
              <span>{workspace.dismissed.length} marked less relevant</span>
              <button disabled={!ready} onClick={() => setFeedbackAction({ kind: "reset" })}>
                Reset relevance feedback
              </button>
            </div>
          )}
          <div className="list-labels" aria-hidden="true">
            <span>COMPETITION</span>
            <span>{view === "Saved" && savedView === "archive" ? "ENDED" : "DATE"}</span>
            <span>PRIZE / REWARD</span>
            <span />
          </div>
          <div className="competition-list">
            {visible.slice(0, limit).map(({ item }, index) => (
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
                compared={comparisonIds.includes(item.id)}
                compareDisabled={
                  !comparisonIds.includes(item.id) && comparisonIds.length >= comparisonLimit
                }
                onCompare={() => toggleComparison(item.id)}
                onSave={() => toggleSaved(item.id)}
                onDismiss={() => toggleDismissed(item.id)}
                onTopic={(topic) => {
                  setSelectedTopics((previous) => [...new Set([...previous, topic])]);
                  setLimit(18);
                }}
                onOpen={() => setSelectedId(item.id)}
              />
            ))}
          </div>
          {unavailable.map((id) => (
            <UnavailableSavedCompetition
              key={id}
              id={id}
              note={workspace.notes[id] ?? ""}
              plan={workspace.participationPlans[id]}
              onSavePlan={(plan) => savePlan(id, plan)}
              onSaveNote={(note) => saveNote(id, note)}
              onUnsave={() =>
                persist((previous) => ({
                  ...previous,
                  saved: previous.saved.filter((value) => value !== id),
                }))
              }
            />
          ))}
          {view === "Less relevant" && missingFeedbackIds.length > 0 && !hasFilters && (
            <div className="missing-feedback">
              <p>
                These marked listings are no longer in the catalog. You can still restore their
                feedback.
              </p>
              {missingFeedbackIds.map((id) => (
                <div key={id}>
                  <span>{id}</span>
                  <button onClick={() => toggleDismissed(id)}>Restore feedback for {id}</button>
                </div>
              ))}
            </div>
          )}
          {!visible.length &&
            !unavailable.length &&
            !(view === "Less relevant" && missingFeedbackIds.length > 0 && !hasFilters) && (
              <div className="empty-state">
                <h2>
                  {view === "Less relevant" && !hasFilters
                    ? "No relevance feedback"
                    : view === "New" && !hasFilters
                      ? "No new competitions"
                      : view === "Saved" && !hasFilters
                        ? savedView === "archive"
                          ? "No archived competitions"
                          : "No saved competitions"
                        : !items.length
                          ? "No competitions available"
                          : "No matching competitions"}
                </h2>
                <p>
                  {view === "Less relevant" && !hasFilters
                    ? "Competitions you mark less relevant will appear here. Restore them individually or reset all feedback."
                    : view === "New" && !hasFilters
                      ? "New discoveries will appear here after your next source update."
                      : view === "Saved" && !hasFilters
                        ? savedView === "archive"
                          ? "Ended saved competitions will appear here automatically. Your notes are kept."
                          : "Use the bookmark beside a competition to save it here."
                        : !items.length
                          ? "Check source coverage or try refreshing the catalog."
                          : "Try a different search or clear the filters."}
                </p>
                {!hasFilters && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      if (!items.length) setCoverageOpen(true);
                      else changeView("All competitions");
                    }}
                  >
                    {!items.length ? "View coverage" : "Browse competitions"}
                  </Button>
                )}
              </div>
            )}
          {visible.length > limit && (
            <div className="load-more">
              <span>
                Showing {Math.min(limit, visible.length)} of {visible.length}
              </span>
              <Button variant="outline" onClick={() => setLimit(limit + 18)}>
                Show more opportunities
                <ChevronDown size={14} />
              </Button>
            </div>
          )}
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
        <div
          className={`status-toast ${unsynced ? "warning" : ""}`}
          role="status"
          aria-live="polite"
        >
          {syncing ? <Loader2 size={14} className="spin" /> : <Check size={14} />}
          <span>
            {unsynced
              ? saveStatus
              : undoItem
                ? `Marked less relevant: ${undoItem.title}`
                : syncMessage || saveStatus}
          </span>
          {undoItem && (
            <button
              onClick={() => {
                if (toggleDismissed(undoItem.id)) setFeedbackUndo(null);
              }}
            >
              Undo
            </button>
          )}
          {unsynced && <button onClick={() => store.retry()}>Retry save</button>}
          <button
            aria-label="Dismiss status"
            onClick={() => {
              store.dismissStatus();
              setSyncMessage("");
              setFeedbackUndo(null);
            }}
          >
            <X size={14} />
          </button>
        </div>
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
      {comparisonOpen && (
        <ComparisonDialog
          items={comparisonItems}
          snapshotIds={new Set(comparisonItems.filter(snapshotOnly).map((item) => item.id))}
          now={now}
          onRemove={toggleComparison}
          onClose={() => setComparisonOpen(false)}
          onAsk={openAssistant}
          canAsk={canAsk}
          returnFocus={() => comparisonReturnFocusRef.current}
        />
      )}
      {feedbackAction && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setFeedbackAction(null);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {feedbackAction.kind === "reset"
                  ? "Reset relevance feedback?"
                  : "Mark as less relevant?"}
              </DialogTitle>
              <DialogDescription>
                {feedbackAction.kind === "reset"
                  ? "Clear all your Less relevant feedback and restore normal rankings. Your saved competitions, notes, plans, and preferences will stay unchanged."
                  : `“${feedbackAction.item.title}” will move lower in relevance rankings, not be deleted. You can reverse this with Undo feedback on its card or Reset relevance feedback.`}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setFeedbackAction(null)}>
                Cancel
              </Button>
              <Button
                onClick={() => {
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
              >
                {feedbackAction.kind === "reset" ? "Reset feedback" : "Mark less relevant"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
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
          compared={comparisonIds.includes(selected.item.id)}
          compareDisabled={
            !comparisonIds.includes(selected.item.id) && comparisonIds.length >= comparisonLimit
          }
          onCompare={() => toggleComparison(selected.item.id)}
          onAsk={canAsk(selected.item) ? () => openAssistant(selected.item) : undefined}
          onSave={() => toggleSaved(selected.item.id)}
          onSaveNote={(note) => saveNote(selected.item.id, note)}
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
      {coverageOpen && (
        <Dialog open onOpenChange={setCoverageOpen}>
          <DialogContent className="coverage-dialog">
            <DialogHeader>
              <DialogTitle>
                Source <span className="text-highlight">coverage</span>
              </DialogTitle>
              <DialogDescription>
                What is connected, when it was checked, and what is missing.
              </DialogDescription>
            </DialogHeader>
            <SourceCoverage sources={catalog.sources} now={now} expanded />
            <p className="coverage-footer">
              Failed sources retain their last successful snapshot. Verify deadlines and eligibility
              on the official event page.{" "}
              <a href="https://info.devpost.com/terms" target="_blank" rel="noopener noreferrer">
                Devpost terms
                <ArrowUpRight size={12} />
              </a>
            </p>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
