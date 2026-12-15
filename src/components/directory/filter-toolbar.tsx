"use client";

import { useRef } from "react";
import { Search, X } from "lucide-react";
import { type SourceStatus, categories } from "@/lib/model";
import { TopicFilter } from "../topic-filter";
import { type Filters } from "./use-filters";

export function categoryLabel(type: string) {
  return type === "ML / Data science"
    ? "ML / Data"
    : type === "Research challenge"
      ? "Research"
      : type === "Hackathon"
        ? "Hackathons"
        : type;
}

export function FilterToolbar({
  filters,
  ready,
  sources,
  topics,
  resultCount,
}: {
  filters: Filters;
  ready: boolean;
  sources: SourceStatus[];
  topics: string[];
  resultCount: number;
}) {
  const searchRef = useRef<HTMLInputElement>(null);
  const archive = filters.view === "Saved" && filters.savedView === "archive";
  return (
    <>
      <div className="filter-toolbar">
        <div className="search-row">
          <Search size={17} />
          <input
            ref={searchRef}
            aria-label="Search competitions"
            disabled={!ready}
            placeholder="Search title, topic, or organizer"
            value={filters.query}
            onChange={(event) => filters.setQuery(event.target.value)}
          />
          {filters.query && (
            <button
              aria-label="Clear search"
              onClick={() => {
                filters.setQuery("");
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
            value={filters.source}
            disabled={!ready}
            onChange={(event) => filters.setSource(event.target.value)}
          >
            <option value="all">All sources</option>
            <option value="manual">Added by you</option>
            {sources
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
          selected={filters.topics}
          disabled={!ready || topics.length === 0}
          onChange={filters.setTopics}
        />
        <label className="select-filter sort-filter">
          <span className="sr-only">Sort opportunities</span>
          <select
            disabled={!ready}
            value={filters.sort}
            onChange={(event) => filters.setSort(event.target.value)}
          >
            <option value="relevance">Relevance</option>
            <option value="deadline">{archive ? "Recently ended" : "Nearest date"}</option>
          </select>
        </label>
      </div>
      {filters.topics.length > 0 && (
        <div className="selected-topics" role="group" aria-label="Selected topics">
          {filters.topics.map((topic) => (
            <button
              key={topic}
              aria-label={`Remove topic: ${topic}`}
              onClick={() => filters.removeTopic(topic)}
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
              aria-pressed={filters.category === type}
              className={filters.category === type ? "selected" : ""}
              onClick={() => filters.setCategory(type)}
            >
              {categoryLabel(type)}
            </button>
          ))}
        </div>
        <p className="results-count" aria-live="polite">
          <strong>{resultCount}</strong>{" "}
          {filters.view === "Saved"
            ? archive
              ? "archived"
              : "saved"
            : resultCount === 1
              ? "competition"
              : "competitions"}
        </p>
      </div>
      {filters.hasFilters && (
        <div className="active-filters">
          <button onClick={filters.clear}>Clear filters</button>
        </div>
      )}
    </>
  );
}
