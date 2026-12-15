import { z } from "zod";
import { type Competition, competitionSchema } from "../../model";
import { base, iso, sourceImage, text } from "./shared";

export function parseCodabenchPage(data: unknown) {
  return z
    .object({
      count: z.number().int().nonnegative(),
      next: z.string().nullable(),
      results: z.array(z.object({ id: z.number().int().positive() })),
    })
    .parse(data);
}

export function parseCodabenchCompetition(data: unknown, checkedAt: string): Competition | null {
  const item = z
    .object({
      id: z.number().int().positive(),
      title: z.string(),
      published: z.boolean(),
      created_by: z.string().nullish(),
      owner_display_name: z.string().nullish(),
      description: z.string().nullish(),
      reward: z.string().nullish(),
      logo: z.unknown().optional(),
      competition_type: z.string().optional(),
      registration_auto_approve: z.boolean().nullish(),
      phases: z.array(z.object({ start: z.string(), end: z.string().nullable() })),
    })
    .parse(data);
  if (!item.published || !item.phases.length) return null;
  const phases = item.phases.map((phase) => {
    const start = iso(phase.start);
    const end = phase.end === null ? null : iso(phase.end);
    if (!start || (phase.end !== null && !end)) throw new Error("Invalid Codabench phase date");
    return { start, end };
  });
  if (!phases.some((phase) => !phase.end || Date.parse(phase.end) > Date.parse(checkedAt)))
    return null;
  let image = null;
  if (typeof item.logo === "string") {
    try {
      const asset = new URL(item.logo);
      // This bucket is publicly readable without signing. Never store expiring CDN credentials.
      if (
        asset.origin === "https://miniodis-rproxy.lisn.upsaclay.fr" &&
        asset.pathname.startsWith("/coda-v2-prod-public/logos/")
      ) {
        asset.search = "";
        image = sourceImage(asset.toString(), "https://www.codabench.org", "logo");
      }
    } catch {
      /* An invalid optional image must not hide the competition. */
    }
  }
  return competitionSchema.parse({
    ...base("codabench", item.id, checkedAt),
    title: text(item.title),
    url: `https://www.codabench.org/competitions/${item.id}/`,
    description: text(item.description ?? "A public Codabench research challenge.").slice(0, 1800),
    image,
    category: "Research challenge",
    tags: item.competition_type ? [item.competition_type] : [],
    organizer: text(item.owner_display_name || item.created_by || "Codabench organizers"),
    reward: item.reward ? text(item.reward) : null,
    opensAt: phases.map((phase) => phase.start).sort()[0],
    challengeEndsAt: phases.some((phase) => !phase.end)
      ? null
      : phases
          .map((phase) => phase.end!)
          .sort()
          .at(-1),
    participation: "Online",
    location: "Online submissions; finals vary",
    eligibility: `${item.registration_auto_approve === false ? "Organizer approval required. " : ""}Eligibility for Indonesia is unverified. Submission windows vary by phase; check the official timeline.`,
  });
}
