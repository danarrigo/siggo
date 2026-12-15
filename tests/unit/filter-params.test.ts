import { expect, it } from "vitest";
import {
  type FilterState,
  filtersSearch,
  parseFilters,
  serializeFilters,
} from "../../src/lib/filter-params";

const defaults = parseFilters(new URLSearchParams());

it("uses defaults for a plain URL and serializes defaults to nothing", () => {
  expect(defaults).toEqual({
    view: "For you",
    savedView: "active",
    query: "",
    topics: [],
    category: "All types",
    source: "all",
    sort: "relevance",
    progress: "all",
    effort: "any",
    format: "any",
    goal: "any",
  });
  expect(filtersSearch(defaults)).toBe("");
});

it("round-trips every filter through the URL", () => {
  const state: FilterState = {
    view: "Saved",
    savedView: "archive",
    query: "vision & video",
    topics: ["games", "time series"],
    category: "Research challenge",
    source: "zindi",
    sort: "relevance",
    progress: "Preparing",
    effort: "weeks",
    format: "in-person",
    goal: "portfolio",
  };
  const search = filtersSearch(state);
  expect(search).toBe(
    "?view=saved&saved=archive&q=vision+%26+video&topic=games&topic=time+series&type=research&source=zindi&sort=relevance&progress=preparing&effort=weeks&format=in-person&goal=portfolio",
  );
  expect(parseFilters(new URLSearchParams(search))).toEqual(state);
});

it("omits a sort that matches the view's default", () => {
  expect(filtersSearch({ ...defaults, view: "All competitions", sort: "deadline" })).toBe(
    "?view=all",
  );
  expect(parseFilters(new URLSearchParams("view=all")).sort).toBe("deadline");
  expect(parseFilters(new URLSearchParams("view=saved&saved=archive")).sort).toBe("deadline");
  expect(serializeFilters({ ...defaults, sort: "deadline" }).get("sort")).toBe("deadline");
});

it("ignores unknown or malformed values instead of applying them", () => {
  expect(
    parseFilters(
      new URLSearchParams(
        "view=bogus&saved=x&type=sports&source=evil&sort=random&progress=done&topic=&effort=year&format=moon&goal=fame",
      ),
    ),
  ).toEqual(defaults);
});
