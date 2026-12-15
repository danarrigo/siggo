"use client";

import { type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { type Filters } from "./use-filters";

export function CompetitionResults({
  filters,
  visibleCount,
  catalogEmpty,
  missingFeedbackIds,
  cards,
  unavailable,
  onRestoreFeedback,
  onCoverage,
}: {
  filters: Filters;
  visibleCount: number;
  catalogEmpty: boolean;
  missingFeedbackIds: string[];
  cards: ReactNode;
  unavailable: ReactNode[];
  onRestoreFeedback: (id: string) => void;
  onCoverage: () => void;
}) {
  const { view, savedView, hasFilters, limit } = filters;
  const showMissing = view === "Less relevant" && missingFeedbackIds.length > 0 && !hasFilters;
  return (
    <>
      <div className="list-labels" aria-hidden="true">
        <span>COMPETITION</span>
        <span>{view === "Saved" && savedView === "archive" ? "ENDED" : "DATE"}</span>
        <span>PRIZE / REWARD</span>
        <span />
      </div>
      <div className="competition-list">{cards}</div>
      {unavailable}
      {showMissing && (
        <div className="missing-feedback">
          <p>
            These marked listings are no longer in the catalog. You can still restore their
            feedback.
          </p>
          {missingFeedbackIds.map((id) => (
            <div key={id}>
              <span>{id}</span>
              <button onClick={() => onRestoreFeedback(id)}>Restore feedback for {id}</button>
            </div>
          ))}
        </div>
      )}
      {!visibleCount && !unavailable.length && !showMissing && (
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
                  : catalogEmpty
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
                  : catalogEmpty
                    ? "Check source coverage or try refreshing the catalog."
                    : "Try a different search or clear the filters."}
          </p>
          {!hasFilters && (
            <Button
              variant="outline"
              onClick={() => {
                if (catalogEmpty) onCoverage();
                else filters.changeView("All competitions");
              }}
            >
              {catalogEmpty ? "View coverage" : "Browse competitions"}
            </Button>
          )}
        </div>
      )}
      {visibleCount > limit && (
        <div className="load-more">
          <span>
            Showing {Math.min(limit, visibleCount)} of {visibleCount}
          </span>
          <Button variant="outline" onClick={filters.showMore}>
            Show more opportunities
            <ChevronDown size={14} />
          </Button>
        </div>
      )}
    </>
  );
}
