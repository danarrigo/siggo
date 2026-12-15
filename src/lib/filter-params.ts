import { type Effort, type Format, type Goal, efforts, formats, goals } from "./choose";
import { type Category, participationStages, sourceIds } from "./model";

export const views = ["For you", "All competitions", "Saved", "New", "Less relevant"] as const;
export type View = (typeof views)[number];
export type SavedView = "active" | "archive";
export type Sort = "relevance" | "deadline";
export type FilterState = {
  view: View;
  savedView: SavedView;
  query: string;
  topics: string[];
  category: "All types" | Category;
  source: string;
  sort: Sort;
  progress: string;
  effort: Effort | "any";
  format: Format | "any";
  goal: Goal | "any";
};

const viewParams: Record<View, string> = {
  "For you": "for-you",
  "All competitions": "all",
  Saved: "saved",
  New: "new",
  "Less relevant": "less-relevant",
};
const categoryParams: Record<Category, string> = {
  "ML / Data science": "ml",
  Hackathon: "hackathon",
  "Research challenge": "research",
};
const progressValues = ["untracked", ...participationStages] as const;
const sourceValues = new Set<string>([...sourceIds, "manual"]);

export function defaultSort(view: View, savedView: SavedView): Sort {
  return view === "All competitions" || (view === "Saved" && savedView === "archive")
    ? "deadline"
    : "relevance";
}

function oneOf<T extends string>(values: readonly T[], value: string | null) {
  return values.find((option) => option === value) ?? "any";
}

function lookup<T extends string>(record: Record<T, string>, value: string | null) {
  return (Object.keys(record) as T[]).find((key) => record[key] === value);
}

export function parseFilters(params: URLSearchParams): FilterState {
  const view = lookup(viewParams, params.get("view")) ?? "For you";
  const savedView = params.get("saved") === "archive" ? "archive" : "active";
  const sort = params.get("sort");
  const progress = progressValues.find(
    (value) => value.toLowerCase() === params.get("progress")?.toLowerCase(),
  );
  const source = params.get("source");
  return {
    view,
    savedView,
    query: params.get("q") ?? "",
    topics: [...new Set(params.getAll("topic").filter(Boolean))],
    category: lookup(categoryParams, params.get("type")) ?? "All types",
    source: source && sourceValues.has(source) ? source : "all",
    sort: sort === "relevance" || sort === "deadline" ? sort : defaultSort(view, savedView),
    progress: progress ?? "all",
    effort: oneOf(efforts, params.get("effort")),
    format: oneOf(formats, params.get("format")),
    goal: oneOf(goals, params.get("goal")),
  };
}

export function serializeFilters(state: FilterState) {
  const params = new URLSearchParams();
  if (state.view !== "For you") params.set("view", viewParams[state.view]);
  if (state.savedView === "archive") params.set("saved", "archive");
  if (state.query) params.set("q", state.query);
  for (const topic of state.topics) params.append("topic", topic);
  if (state.category !== "All types") params.set("type", categoryParams[state.category]);
  if (state.source !== "all") params.set("source", state.source);
  if (state.sort !== defaultSort(state.view, state.savedView)) params.set("sort", state.sort);
  if (state.progress !== "all") params.set("progress", state.progress.toLowerCase());
  if (state.effort !== "any") params.set("effort", state.effort);
  if (state.format !== "any") params.set("format", state.format);
  if (state.goal !== "any") params.set("goal", state.goal);
  return params;
}

export function filtersSearch(state: FilterState) {
  const search = serializeFilters(state).toString();
  return search ? `?${search}` : "";
}
