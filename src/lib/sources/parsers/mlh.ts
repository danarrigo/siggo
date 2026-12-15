import { load } from "cheerio";
import { z } from "zod";
import { competitionSchema } from "../../model";
import { base, iso, sourceImage, text, url } from "./shared";

const mlhEvent = z.object({
  id: z.string(),
  name: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
  url: z.string(),
  websiteUrl: z.string().nullish(),
  formatType: z.string(),
  location: z.string(),
  organizationName: z.string().nullish(),
  backgroundUrl: z.unknown().optional(),
  logoUrl: z.unknown().optional(),
  customFields: z.object({ hackathon_focus: z.array(z.string()).optional() }).optional(),
});
export function parseMLH(html: string, checkedAt: string) {
  const $ = load(html);
  const json = $("script[data-page='app'][type='application/json']").text();
  if (!json) throw new Error("MLH listing structure changed");
  const page = z
    .object({ props: z.object({ upcomingEvents: z.array(mlhEvent) }) })
    .parse(JSON.parse(json));
  return page.props.upcomingEvents.map((item) =>
    competitionSchema.parse({
      ...base("mlh", item.id, checkedAt),
      title: text(item.name),
      url: url(item.url, "https://www.mlh.com"),
      description: `Build a project at ${text(item.name)}. ${item.formatType === "digital" ? "An online hackathon" : `Hosted in ${text(item.location)}`} in the MLH season. Registration cutoffs and country eligibility must be checked with the organizer.`,
      image:
        sourceImage(item.backgroundUrl, "https://www.mlh.com") ??
        sourceImage(item.logoUrl, "https://www.mlh.com", "logo"),
      category: "Hackathon",
      tags: (item.customFields?.hackathon_focus ?? []).slice(0, 40),
      organizer: item.organizationName ?? "MLH community",
      opensAt: iso(item.startsAt),
      eventEndsAt: iso(item.endsAt),
      participation:
        item.formatType === "digital"
          ? "Online"
          : item.formatType === "physical"
            ? "In person"
            : "Check format",
      location: text(item.location),
    }),
  );
}
