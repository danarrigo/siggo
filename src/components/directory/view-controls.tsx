"use client";

import { RefreshCw } from "lucide-react";
import { participationStages } from "@/lib/model";
import { type Filters, views } from "./use-filters";

export function ViewRow({
  filters,
  savedCount,
  newCount,
  dismissedCount,
  canRefresh,
  syncing,
  onRefresh,
}: {
  filters: Filters;
  savedCount: number;
  newCount: number;
  dismissedCount: number;
  canRefresh: boolean;
  syncing: boolean;
  onRefresh: () => void;
}) {
  return (
    <div className="view-row">
      <nav className="view-tabs" aria-label="Catalog view">
        {views.map((tab) => (
          <button
            key={tab}
            aria-current={filters.view === tab ? "page" : undefined}
            className={filters.view === tab ? "active" : ""}
            onClick={() => filters.changeView(tab)}
          >
            {tab}
            {tab === "Saved" && <span>{savedCount}</span>}
            {tab === "New" && <span>{newCount}</span>}
            {tab === "Less relevant" && <span>{dismissedCount}</span>}
          </button>
        ))}
      </nav>
      {canRefresh && (
        <button
          className="refresh-button"
          onClick={onRefresh}
          disabled={syncing}
          aria-label="Refresh sources"
        >
          <RefreshCw size={14} className={syncing ? "spin" : ""} />
          <span>{syncing ? "Checking…" : "Refresh"}</span>
        </button>
      )}
    </div>
  );
}

export function SavedControls({
  filters,
  savedCount,
  archivedCount,
}: {
  filters: Filters;
  savedCount: number;
  archivedCount: number;
}) {
  return (
    <>
      <div className="saved-view-controls" role="group" aria-label="Saved competition status">
        {(["active", "archive"] as const).map((tab) => (
          <button
            key={tab}
            aria-pressed={filters.savedView === tab}
            onClick={() => filters.changeSavedView(tab)}
          >
            {tab === "active" ? "Current" : "Archive"}{" "}
            <span>{tab === "active" ? savedCount - archivedCount : archivedCount}</span>
          </button>
        ))}
        <p>
          {filters.savedView === "archive"
            ? "Ended listings stay here with notes and plans."
            : "A missing listing is not assumed ended."}
        </p>
      </div>
      <label className="progress-filter">
        Participation progress
        <select
          aria-label="Filter saved by progress"
          value={filters.progress}
          onChange={(event) => filters.setProgress(event.target.value)}
        >
          <option value="all">All progress</option>
          <option value="untracked">Not tracking</option>
          {participationStages.map((stage) => (
            <option key={stage}>{stage}</option>
          ))}
        </select>
      </label>
    </>
  );
}
