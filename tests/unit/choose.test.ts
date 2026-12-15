import { expect, it } from "vitest";
import {
  categoryExplainers,
  effortLabel,
  effortOf,
  glanceFacts,
  matchesFormat,
  matchesGoal,
  pickerFilters,
} from "../../src/lib/choose";
import { type Competition, categories } from "../../src/lib/model";
import { savedCompetition } from "../fixtures/saved-competition";

const now = Date.parse("2026-12-15T12:00:00Z");
const item = (overrides: Partial<Competition>): Competition => ({
  ...savedCompetition,
  opensAt: null,
  registrationEndsAt: null,
  submissionEndsAt: null,
  challengeEndsAt: null,
  eventEndsAt: null,
  listedDeadline: undefined,
  registrationOpen: null,
  reward: null,
  ...overrides,
});

it("explains every category in plain language", () => {
  for (const category of categories) expect(categoryExplainers[category]).toMatch(/\w+\./);
  expect(categoryExplainers.Hackathon).toContain("1–3 days");
});

it("labels effort from the opening date to the end date", () => {
  const opens = "2026-12-01T00:00:00Z";
  expect(effortLabel(item({ opensAt: opens, eventEndsAt: "2026-12-03T00:00:00Z" }))).toBe(
    "Weekend sprint",
  );
  expect(effortLabel(item({ opensAt: opens, eventEndsAt: "2026-12-04T00:00:00Z" }))).toBe(
    "Weekend sprint",
  );
  expect(effortLabel(item({ opensAt: opens, challengeEndsAt: "2026-12-04T00:00:01Z" }))).toBe(
    "Few weeks",
  );
  expect(effortLabel(item({ opensAt: opens, submissionEndsAt: "2027-01-12T00:00:00Z" }))).toBe(
    "Few weeks",
  );
  expect(effortLabel(item({ opensAt: opens, submissionEndsAt: "2027-01-13T00:00:00Z" }))).toBe(
    "Multi-month",
  );
  expect(effortLabel(item({ opensAt: "2026-12-05", eventEndsAt: "2026-12-07" }))).toBe(
    "Weekend sprint",
  );
});

it("reports an unknown duration instead of guessing", () => {
  expect(effortLabel(item({ opensAt: "2026-12-01T00:00:00Z" }))).toBe("Duration unknown");
  expect(effortLabel(item({ eventEndsAt: "2026-12-03T00:00:00Z" }))).toBe("Duration unknown");
  expect(
    effortLabel(item({ opensAt: "2026-12-01T00:00:00Z", listedDeadline: "2026-12-02T00:00:00Z" })),
  ).toBe("Duration unknown");
  expect(
    effortOf(item({ opensAt: "2026-12-10T00:00:00Z", eventEndsAt: "2026-12-01T00:00:00Z" })),
  ).toBeNull();
});

it("summarises facts at a glance without inventing unknowns", () => {
  expect(glanceFacts(item({}), now)).toEqual({
    format: "Online",
    cost: "Cost unknown",
    prize: "No prize listed",
    hasPrize: false,
    timeLeft: "Time left unknown",
    registration: "unknown",
  });
  const facts = glanceFacts(
    item({
      participation: "Check format",
      entryFee: "Free",
      reward: " $5,000 ",
      challengeEndsAt: "2026-12-16T12:00:00Z",
      registrationOpen: true,
    }),
    now,
  );
  expect(facts).toMatchObject({
    format: "Check format",
    cost: "Free",
    prize: "$5,000",
    timeLeft: "1 day left",
    registration: "open",
  });
  expect(glanceFacts(item({ submissionEndsAt: "2026-12-20" }), now).timeLeft).toBe("~6 days left");
  expect(glanceFacts(item({ eventEndsAt: "2026-12-01T00:00:00Z" }), now).timeLeft).toBe("Ended");
  expect(glanceFacts(item({ eventEndsAt: "2030-01-01T00:00:00Z" }), now).timeLeft).toBe(
    "Long-running",
  );
  expect(
    glanceFacts(item({ registrationOpen: true, registrationEndsAt: "2026-12-01T00:00:00Z" }), now)
      .registration,
  ).toBe("closed");
  expect(glanceFacts(item({ registrationOpen: false }), now).registration).toBe("closed");
  expect(glanceFacts(item({ entryFee: "Paid" }), now).cost).toBe("Paid");
});

it("maps picker answers to filters and goals to sensible preferences", () => {
  expect(pickerFilters({ time: "weekend", format: "online", goal: "prize" })).toEqual({
    effort: "weekend",
    format: "online",
    goal: "prize",
  });
  expect(pickerFilters({ time: "any", format: "any", goal: null })).toEqual({
    effort: "any",
    format: "any",
    goal: "any",
  });
  expect(matchesGoal(item({ reward: "$1,000" }), "prize")).toBe(true);
  expect(matchesGoal(item({ reward: "  " }), "prize")).toBe(false);
  expect(matchesGoal(item({ category: "ML / Data science" }), "learning")).toBe(true);
  expect(matchesGoal(item({ category: "Research challenge" }), "learning")).toBe(true);
  expect(matchesGoal(item({ category: "Hackathon" }), "learning")).toBe(false);
  expect(matchesGoal(item({ category: "Hackathon" }), "portfolio")).toBe(true);
  expect(matchesGoal(item({ category: "Research challenge" }), "portfolio")).toBe(false);
  expect(matchesFormat(item({ participation: "Online" }), "online")).toBe(true);
  expect(matchesFormat(item({ participation: "Hybrid" }), "in-person")).toBe(true);
  expect(matchesFormat(item({ participation: "In person" }), "online")).toBe(false);
  expect(matchesFormat(item({ participation: "Check format" }), "online")).toBe(false);
});
