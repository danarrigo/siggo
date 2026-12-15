"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { type PickerAnswers, pickerFilters } from "@/lib/choose";
import {
  type FilterState,
  type SavedView,
  type View,
  defaultSort,
  filtersSearch,
  parseFilters,
  views,
} from "@/lib/filter-params";

export { views, type View };
const pageSize = 18;

// Shallow history updates keep the URL shareable without re-rendering the server page.
function writeUrl(state: FilterState, mode: "push" | "replace") {
  const { pathname, search, hash } = window.location;
  const next = filtersSearch(state);
  if (next === search) return;
  window.history[mode === "push" ? "pushState" : "replaceState"](null, "", pathname + next + hash);
}

export function useFilters() {
  const searchParams = useSearchParams();
  const [state, setState] = useState(() => parseFilters(new URLSearchParams(searchParams)));
  const latest = useRef(state);
  // Follow back/forward and other external URL changes, ignoring stale router updates.
  useEffect(() => {
    const restore = () => {
      const fromUrl = parseFilters(new URLSearchParams(window.location.search));
      if (filtersSearch(fromUrl) === filtersSearch(latest.current)) return;
      latest.current = fromUrl;
      setState(fromUrl);
    };
    if (searchParams.toString() === window.location.search.slice(1)) restore();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [searchParams]);
  function update(change: Partial<FilterState>, mode: "push" | "replace" = "push") {
    latest.current = { ...latest.current, ...change };
    setState(latest.current);
    writeUrl(latest.current, mode);
  }
  const { view, savedView, query, topics, category, source, progress, effort, format } = state;
  const pageKey = JSON.stringify([
    view,
    savedView,
    query,
    topics,
    category,
    source,
    progress,
    effort,
    format,
  ]);
  const [page, setPage] = useState({ key: pageKey, limit: pageSize });
  const limit = page.key === pageKey ? page.limit : pageSize;
  const hasFilters = Boolean(
    query ||
    category !== "All types" ||
    source !== "all" ||
    topics.length > 0 ||
    (view === "Saved" && progress !== "all") ||
    effort !== "any" ||
    format !== "any" ||
    state.goal !== "any",
  );
  return {
    ...state,
    limit,
    hasFilters,
    changeView(next: View) {
      update({ view: next, sort: defaultSort(next, latest.current.savedView) });
    },
    changeSavedView(next: SavedView) {
      update({ savedView: next, sort: defaultSort("Saved", next) });
    },
    setQuery(next: string) {
      update({ query: next }, "replace");
    },
    setTopics(next: string[]) {
      update({ topics: next });
    },
    addTopic(topic: string) {
      update({ topics: [...new Set([...latest.current.topics, topic])] });
    },
    removeTopic(topic: string) {
      update({ topics: latest.current.topics.filter((value) => value !== topic) });
    },
    setCategory(next: string) {
      update({ category: next as FilterState["category"] });
    },
    setSource(next: string) {
      update({ source: next });
    },
    setSort(next: string) {
      update({ sort: next === "deadline" ? "deadline" : "relevance" });
    },
    setProgress(next: string) {
      update({ progress: next });
    },
    applyPicker(answers: PickerAnswers) {
      update(pickerFilters(answers));
    },
    resetPicker() {
      update({ effort: "any", format: "any", goal: "any" });
    },
    showMore() {
      setPage({ key: pageKey, limit: limit + pageSize });
    },
    clear() {
      update({
        query: "",
        topics: [],
        category: "All types",
        source: "all",
        progress: "all",
        effort: "any",
        format: "any",
        goal: "any",
      });
    },
  };
}
export type Filters = ReturnType<typeof useFilters>;
