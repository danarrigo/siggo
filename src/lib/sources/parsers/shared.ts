import { load } from "cheerio";
import { type Competition, type SourceId } from "../../model";
import { competitionImageUrl } from "../../competition-images";

export function sourceImage(value: unknown, base: string, kind: "cover" | "logo" = "cover") {
  const url = competitionImageUrl(value, base);
  return url ? { url, kind } : null;
}

export function text(value: string) {
  const $ = load(value);
  $("script, style").remove();
  return $.text().replace(/\s+/g, " ").trim();
}
export function iso(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  // Only accept explicit timestamps, not ambiguous locale-formatted dates.
  if (!/^\d{4}-\d{2}-\d{2}T/.test(value)) return null;
  const withZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value) ? value : value + "Z";
  const millis = Date.parse(withZone);
  return Number.isFinite(millis) ? new Date(millis).toISOString() : null;
}
export function url(value: string, base: string) {
  const parsed = new URL(value, base);
  if (parsed.protocol !== "https:" || parsed.username || parsed.password)
    throw new Error("Invalid source URL");
  return parsed.toString();
}
export function base(source: SourceId, id: string | number, checkedAt: string): Competition {
  return {
    id: `${source}:${id}`,
    source,
    title: "",
    url: "https://example.invalid",
    description: "",
    category: "ML / Data science",
    tags: [],
    organizer: "",
    reward: null,
    opensAt: null,
    registrationEndsAt: null,
    submissionEndsAt: null,
    challengeEndsAt: null,
    eventEndsAt: null,
    registrationOpen: null,
    participation: "Check format",
    location: "Check organizer rules",
    entryFee: "Unknown",
    eligibility: "Eligibility for Indonesia is unverified. Check the organizer's rules.",
    lastSeenAt: checkedAt,
  };
}
