import { z } from "zod";
import { competitionSchema } from "../../model";
import { base, iso, sourceImage, text } from "./shared";

const evalRow = z.object({
  id: z.number(),
  title: z.string(),
  short_description: z.string().nullish(),
  description: z.string().nullish(),
  image: z.unknown().optional(),
  start_date: z.string().nullish(),
  end_date: z.string().nullish(),
  list_tags: z.array(z.string()).nullish(),
  creator: z.object({ team_name: z.string().optional() }).nullish(),
  is_registration_open: z.boolean().nullish(),
  allowed_email_domains: z.array(z.string()).optional(),
  manual_participant_approval: z.boolean().optional(),
});
export const evalPage = z.object({
  results: z.array(evalRow),
  next: z.string().nullable(),
  count: z.number(),
});
export function parseEvalAI(data: unknown, checkedAt: string) {
  const page = evalPage.parse(data);
  return {
    next: page.next,
    items: page.results.map((item) =>
      competitionSchema.parse({
        ...base("evalai", item.id, checkedAt),
        title: text(item.title),
        url: `https://eval.ai/web/challenges/challenge-page/${item.id}/overview`,
        description: text(
          [item.short_description, item.description].filter(Boolean).join(" ") ||
            "Research challenge hosted on EvalAI.",
        ).slice(0, 2000),
        image: sourceImage(item.image, "https://media.eval.ai", "logo"),
        category: "Research challenge",
        tags: (item.list_tags ?? []).slice(0, 40).map((tag) => tag.slice(0, 100)),
        organizer: item.creator?.team_name ?? "EvalAI challenge organizers",
        opensAt: iso(item.start_date),
        challengeEndsAt: iso(item.end_date),
        registrationOpen: item.is_registration_open ?? null,
        participation: "Online",
        location: "Online submissions; finals vary",
        eligibility: item.allowed_email_domains?.length
          ? "Restricted email domains. Check whether your student email qualifies."
          : item.manual_participant_approval
            ? "Organizer approval required. Country eligibility is unverified."
            : base("evalai", item.id, checkedAt).eligibility,
      }),
    ),
  };
}
