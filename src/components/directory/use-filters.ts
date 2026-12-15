"use client";

import { useState } from "react";

export type View = "For you" | "All competitions" | "Saved" | "New" | "Less relevant";
export type SavedView = "active" | "archive";
export const views: View[] = ["For you", "All competitions", "Saved", "New", "Less relevant"];
const pageSize = 18;

export function defaultSort(view: View, savedView: SavedView) {
  return view === "All competitions" || (view === "Saved" && savedView === "archive")
    ? "deadline"
    : "relevance";
}

export function useFilters() {
  const [view, setView] = useState<View>("For you");
  const [savedView, setSavedView] = useState<SavedView>("active");
  const [query, setQueryValue] = useState("");
  const [topics, setTopicsValue] = useState<string[]>([]);
  const [category, setCategoryValue] = useState("All types");
  const [source, setSourceValue] = useState("all");
  const [sort, setSort] = useState("relevance");
  const [progress, setProgressValue] = useState("all");
  const [limit, setLimit] = useState(pageSize);
  const hasFilters = Boolean(
    query ||
    category !== "All types" ||
    source !== "all" ||
    topics.length > 0 ||
    (view === "Saved" && progress !== "all"),
  );
  return {
    view,
    savedView,
    query,
    topics,
    category,
    source,
    sort,
    progress,
    limit,
    hasFilters,
    changeView(next: View) {
      setView(next);
      setLimit(pageSize);
      setSort(defaultSort(next, savedView));
    },
    changeSavedView(next: SavedView) {
      setSavedView(next);
      setSort(defaultSort("Saved", next));
      setLimit(pageSize);
    },
    setQuery(next: string) {
      setQueryValue(next);
      setLimit(pageSize);
    },
    setTopics(next: string[]) {
      setTopicsValue(next);
      setLimit(pageSize);
    },
    addTopic(topic: string) {
      setTopicsValue((previous) => [...new Set([...previous, topic])]);
      setLimit(pageSize);
    },
    removeTopic(topic: string) {
      setTopicsValue((previous) => previous.filter((value) => value !== topic));
      setLimit(pageSize);
    },
    setCategory(next: string) {
      setCategoryValue(next);
      setLimit(pageSize);
    },
    setSource(next: string) {
      setSourceValue(next);
      setLimit(pageSize);
    },
    setSort,
    setProgress(next: string) {
      setProgressValue(next);
      setLimit(pageSize);
    },
    showMore() {
      setLimit(limit + pageSize);
    },
    clear() {
      setQueryValue("");
      setTopicsValue([]);
      setCategoryValue("All types");
      setSourceValue("all");
      setProgressValue("all");
      setLimit(pageSize);
    },
  };
}
export type Filters = ReturnType<typeof useFilters>;
