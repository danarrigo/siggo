import { load } from "cheerio";
import { z } from "zod";
import { type Competition, competitionSchema } from "../../model";
import { base, iso, text, url } from "./shared";

const devEventsJsonLd = z.object({
  "@type": z.union([z.string(), z.array(z.string())]),
  name: z.string().trim().min(1).max(500),
  url: z.string(),
  description: z.string().nullish(),
  startDate: z.string().nullish(),
  endDate: z.string().nullish(),
  eventAttendanceMode: z.string().nullish(),
  location: z
    .union([
      z.string(),
      z.object({
        name: z.string().nullish(),
        address: z
          .union([
            z.string(),
            z.object({
              addressLocality: z.string().nullish(),
              addressCountry: z.string().nullish(),
            }),
          ])
          .nullish(),
      }),
    ])
    .nullish(),
  organizer: z.union([z.string(), z.object({ name: z.string().nullish() })]).nullish(),
});

export function parseDevEvents(html: string, checkedAt: string) {
  const $ = load(html);
  const items = new Map<string, Competition>();
  let recognized = 0;
  $("script[type='application/ld+json']").each((_, element) => {
    let raw: unknown;
    try {
      raw = JSON.parse($(element).text());
    } catch {
      return;
    }
    for (const candidate of Array.isArray(raw) ? raw : [raw]) {
      const parsed = devEventsJsonLd.safeParse(candidate);
      if (!parsed.success) continue;
      recognized++;
      const event = parsed.data;
      let destination: URL;
      try {
        destination = new URL(url(event.url, "https://dev.events"));
      } catch {
        continue;
      }
      // Exclude external sponsored ads and promoted courses that are not hackathon listings.
      if (
        destination.origin !== "https://dev.events" ||
        /^\/courses\//i.test(destination.pathname) ||
        /\bmasterclass\b/i.test(event.name)
      )
        continue;
      const slug = destination.pathname.replace(/^\/+|\/+$/g, "");
      if (!slug) continue;
      const mode = event.eventAttendanceMode ?? "";
      const participation = /OnlineEventAttendanceMode/i.test(mode)
        ? "Online"
        : /OfflineEventAttendanceMode/i.test(mode)
          ? "In person"
          : /MixedEventAttendanceMode/i.test(mode)
            ? "Hybrid"
            : "Check format";
      const loc =
        typeof event.location === "string"
          ? event.location
          : event.location?.name ||
            (typeof event.location?.address === "string"
              ? event.location.address
              : [event.location?.address?.addressLocality, event.location?.address?.addressCountry]
                  .filter(Boolean)
                  .join(", "));
      const organizer =
        typeof event.organizer === "string"
          ? event.organizer
          : event.organizer?.name || "Check organizer rules";
      const opensAt =
        iso(event.startDate) ??
        (event.startDate && z.iso.date().safeParse(event.startDate).success
          ? event.startDate
          : null);
      const eventEndsAt =
        iso(event.endDate) ??
        (event.endDate && z.iso.date().safeParse(event.endDate).success ? event.endDate : null);
      const item = competitionSchema.parse({
        ...base("devevents", slug, checkedAt),
        title: text(event.name),
        url: destination.toString(),
        description: (
          text(event.description ?? "") ||
          "Hackathon listed on dev.events. Check the official event page for rules, registration, and submission cutoffs."
        ).slice(0, 700),
        category: "Hackathon",
        tags: ["hackathon"],
        organizer: text(organizer) || "Check organizer rules",
        opensAt,
        eventEndsAt,
        participation,
        location:
          text(loc || "") || (participation === "Online" ? "Online" : "Check organizer rules"),
        image: null,
      });
      items.set(item.id, item);
    }
  });
  if (!recognized) throw new Error("dev.events listing structure changed");
  return [...items.values()];
}
