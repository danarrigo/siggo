import { z } from "zod";
import { type Competition, competitionSchema } from "../../model";
import { base, iso, text, url } from "./shared";

const hackClubRow = z.object({
  id: z.string().min(1).max(120),
  name: z.string().trim().min(1).max(500),
  website: z.string().nullish(),
  start: z.string().nullish(),
  end: z.string().nullish(),
  city: z.string().nullish(),
  state: z.string().nullish(),
  country: z.string().nullish(),
  virtual: z.boolean().nullish(),
  hybrid: z.boolean().nullish(),
  apac: z.boolean().nullish(),
  mlhAssociated: z.boolean().nullish(),
});

export function parseHackClub(data: unknown, checkedAt: string) {
  const rows = z.array(hackClubRow).parse(data);
  const items: Competition[] = [];
  for (const item of rows) {
    let destination: string;
    try {
      destination = item.website ? url(item.website, "https://hackathons.hackclub.com") : "";
    } catch {
      continue;
    }
    if (!destination) continue;
    const participation = item.hybrid
      ? "Hybrid"
      : item.virtual
        ? "Online"
        : item.city || item.country
          ? "In person"
          : "Check format";
    const place = [item.city, item.state, item.country].filter(Boolean).join(", ");
    const location = place || (participation === "Online" ? "Online" : "Check organizer rules");
    const tags = [
      "hackathon",
      "high-school",
      ...(item.apac ? ["APAC"] : []),
      ...(item.mlhAssociated ? ["MLH"] : []),
    ];
    items.push(
      competitionSchema.parse({
        ...base("hackclub", item.id, checkedAt),
        title: text(item.name),
        url: destination,
        description: `Student hackathon listed on Hack Club Hackathons (${location}). Event dates are not registration or submission cutoffs.`,
        category: "Hackathon",
        tags,
        organizer: "Hack Club community",
        opensAt: iso(item.start),
        eventEndsAt: iso(item.end),
        participation,
        location,
        eligibility:
          "Primarily high school student hackathons; verify age and country eligibility with the organizer.",
        metadataSource: {
          name: "Hack Club Hackathons",
          url: "https://hackathons.hackclub.com/",
        },
        image: null,
      }),
    );
  }
  return items;
}
