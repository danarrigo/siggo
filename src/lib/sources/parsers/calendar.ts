import { z } from "zod";
import { canonicalUrl, competitionSchema, deadlineTime } from "../../model";
import { base, text } from "./shared";

export function calendarDate(value: string | null | undefined) {
  const match = value?.trim().match(/^(\d{1,2}) ([A-Za-z]{3}) (\d{4})$/);
  if (!match) return null;
  const month =
    ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(
      match[2].toLowerCase(),
    ) + 1;
  if (!month) return null;
  const date = `${match[3]}-${String(month).padStart(2, "0")}-${match[1].padStart(2, "0")}`;
  return z.iso.date().safeParse(date).success ? date : null;
}

export function parseOpenCalendar(
  data: unknown,
  checkedAt: string,
  platform: "zindi" | "codabench" | "devpost",
) {
  const raw = z.object({ data: z.array(z.unknown()) }).parse(data);
  const selected = raw.data.filter(
    (row) =>
      typeof row === "object" &&
      row !== null &&
      "platform" in row &&
      typeof row.platform === "string" &&
      row.platform.toLowerCase() === platform,
  );
  const entries = z
    .array(
      z.object({
        name: z.string(),
        url: z.string(),
        tags: z.array(z.string()).nullish(),
        launched: z.string().nullish(),
        deadline: z.string(),
        "registration-deadline": z.string().nullish(),
        sponsor: z.string().nullish(),
        prize: z.string().nullish(),
        note: z.string().nullish(),
        "additional-urls": z.array(z.string()).optional(),
      }),
    )
    .parse(selected);
  const candidates = new Set<number>();
  const items = entries.flatMap((item) => {
    const deadline = calendarDate(item.deadline);
    if (!deadline) throw new Error("Invalid calendar submission date");
    if (deadlineTime(deadline) <= Date.parse(checkedAt)) return [];
    const destination = new URL(item.url);
    const zindi = platform === "zindi";
    const codabench = platform === "codabench";
    const zindiOrigins = [
      "https://zindi.africa",
      "https://zindi.world",
      "https://www.zindi.africa",
      "https://www.zindi.world",
    ];
    const codabenchOrigins = ["https://www.codabench.org", "https://codabench.org"];
    const match = destination.pathname.match(
      zindi ? /^\/competitions\/([a-z0-9-]+)(?:\/leaderboard)?\/?$/i : /^\/competitions\/(\d+)\/?$/,
    )?.[1];
    if (
      destination.protocol !== "https:" ||
      destination.username ||
      destination.password ||
      (zindi && (!match || !zindiOrigins.includes(destination.origin)))
    )
      throw new Error("Unexpected calendar competition URL");
    const numericId =
      codabench && codabenchOrigins.includes(destination.origin) && match ? Number(match) : null;
    if (codabench)
      for (const link of [item.url, ...(item["additional-urls"] ?? [])]) {
        try {
          const related = new URL(link);
          const id = Number(related.pathname.match(/^\/competitions\/(\d+)\/?$/)?.[1]);
          if (
            codabenchOrigins.includes(related.origin) &&
            !related.username &&
            !related.password &&
            Number.isSafeInteger(id) &&
            id > 0
          )
            candidates.add(id);
        } catch {
          /* Additional links can refer to non-API resources. */
        }
      }
    const identifier = zindi ? match! : (numericId ?? canonicalUrl(destination.toString()));
    const name = zindi ? "Zindi" : codabench ? "Codabench" : "Devpost";
    return [
      competitionSchema.parse({
        ...base(platform, identifier, checkedAt),
        ...(platform === "devpost"
          ? {
              metadataSource: {
                name: "MLContests calendar",
                url: "https://github.com/mlcontests/mlcontests.github.io",
              },
            }
          : {}),
        title: text(item.name),
        url: zindi
          ? `https://zindi.world/competitions/${identifier}`
          : numericId
            ? `https://www.codabench.org/competitions/${numericId}/`
            : destination.toString(),
        description: text(
          `Listed in MLContests' open competition calendar. ${item.note ?? `Verify current rules and eligibility on ${name}.`}`,
        ).slice(0, 1200),
        category:
          platform === "devpost" || item.tags?.includes("hackathon")
            ? "Hackathon"
            : zindi
              ? "ML / Data science"
              : "Research challenge",
        tags: (item.tags ?? []).slice(0, 40).map((tag) => tag.slice(0, 100)),
        organizer: text(item.sponsor || `${name} competition organizers`),
        reward: item.prize ? text(item.prize) : null,
        opensAt: calendarDate(item.launched),
        registrationEndsAt: calendarDate(item["registration-deadline"]),
        submissionEndsAt: deadline,
        participation: item.tags?.includes("in-person") ? "In person" : "Online",
        location: item.tags?.includes("in-person")
          ? "Check the organizer's venue"
          : "Online submissions; finals vary",
      }),
    ];
  });
  return { items, candidates: [...candidates] };
}
