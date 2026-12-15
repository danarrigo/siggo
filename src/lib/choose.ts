import { type Category, type Competition, deadlineTime, endDate, isDateOnly } from "./model";

export const categoryExplainers: Record<Category, string> = {
  "ML / Data science": "Leaderboard-scored modelling, solo or team, usually over several weeks.",
  Hackathon: "Build a project during a short event, usually 1–3 days.",
  "Research challenge": "A benchmark or paper-track challenge.",
};

export const efforts = ["weekend", "weeks", "months"] as const;
export type Effort = (typeof efforts)[number];
export const effortLabels: Record<Effort, string> = {
  weekend: "Weekend sprint",
  weeks: "Few weeks",
  months: "Multi-month",
};

// Date-only values span their whole calendar day so a Friday–Sunday event stays a weekend.
function startTime(value: string) {
  return Date.parse(isDateOnly(value) ? `${value}T00:00:00Z` : value);
}
function endTime(value: string) {
  return Date.parse(isDateOnly(value) ? `${value}T23:59:59Z` : value);
}

export function effortOf(item: Competition): Effort | null {
  const end = endDate(item);
  if (!item.opensAt || !end) return null;
  const days = (endTime(end) - startTime(item.opensAt)) / 86400000;
  if (!Number.isFinite(days) || days < 0) return null;
  return days <= 3 ? "weekend" : days <= 42 ? "weeks" : "months";
}

export function effortLabel(item: Competition) {
  const effort = effortOf(item);
  return effort ? effortLabels[effort] : "Duration unknown";
}

export const formats = ["online", "in-person"] as const;
export type Format = (typeof formats)[number];
export function matchesFormat(item: Competition, format: Format) {
  if (item.participation === "Hybrid") return true;
  return item.participation === (format === "online" ? "Online" : "In person");
}

export const goals = ["prize", "learning", "portfolio"] as const;
export type Goal = (typeof goals)[number];
export const goalLabels: Record<Goal, string> = {
  prize: "Win a prize",
  learning: "Learn and practise",
  portfolio: "Build a portfolio project",
};
export function matchesGoal(item: Competition, goal: Goal) {
  if (goal === "prize") return Boolean(item.reward?.trim());
  if (goal === "learning")
    return item.category === "ML / Data science" || item.category === "Research challenge";
  return item.category === "Hackathon";
}

export type PickerAnswers = {
  time: Effort | "any";
  format: Format | "any";
  goal: Goal | null;
};
export function pickerFilters(answers: PickerAnswers) {
  return { effort: answers.time, format: answers.format, goal: answers.goal ?? ("any" as const) };
}

export function glanceFacts(item: Competition, now: number) {
  const end = endDate(item);
  const days = end ? Math.ceil((deadlineTime(end) - now) / 86400000) : null;
  const timeLeft =
    days === null
      ? "Time left unknown"
      : days <= 0
        ? "Ended"
        : days > 730
          ? "Long-running"
          : `${isDateOnly(end!) ? "~" : ""}${days} ${days === 1 ? "day" : "days"} left`;
  const registration =
    item.registrationOpen === false ||
    (item.registrationEndsAt && deadlineTime(item.registrationEndsAt) <= now)
      ? "closed"
      : item.registrationOpen === true
        ? "open"
        : "unknown";
  return {
    format: item.participation === "Check format" ? "Check format" : item.participation,
    cost: item.entryFee === "Unknown" ? "Cost unknown" : item.entryFee,
    prize: item.reward?.trim() || "No prize listed",
    hasPrize: Boolean(item.reward?.trim()),
    timeLeft,
    registration,
  };
}
