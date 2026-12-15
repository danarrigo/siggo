import { z } from "zod";
import { competitionSchema } from "../../model";
import { kagglePreviewPrefix } from "../../competition-images";
import { base, iso, sourceImage, text, url } from "./shared";

function kaggleUrl(ref: string) {
  const value = /^[a-z0-9-]+$/i.test(ref) ? `/competitions/${ref}` : ref;
  const parsed = new URL(url(value, "https://www.kaggle.com"));
  const match = parsed.pathname.match(/^\/(?:competitions|c)\/([a-z0-9-]+)\/?$/i);
  if (!["https://www.kaggle.com", "https://kaggle.com"].includes(parsed.origin) || !match)
    throw new Error("Invalid Kaggle competition URL");
  return `https://www.kaggle.com/competitions/${match[1]}`;
}

const kaggleRow = z.object({
  id: z.number().int().positive().nullish().catch(null),
  ref: z.string(),
  title: z.string(),
  description: z.string().nullish(),
  deadline: z.string().nullish(),
  category: z.string().nullish(),
  reward: z.union([z.string(), z.number()]).nullish(),
  imageUrl: z.unknown().optional(),
  thumbnailImageUrl: z.unknown().optional(),
  tags: z.array(z.object({ name: z.string() })).optional(),
});
export function parseKaggle(data: unknown, checkedAt: string) {
  return z
    .array(kaggleRow)
    .parse(data)
    .map((item) =>
      competitionSchema.parse({
        ...base("kaggle", item.ref, checkedAt),
        title: text(item.title),
        url: kaggleUrl(item.ref),
        description: text(item.description ?? "Machine learning competition on Kaggle.").slice(
          0,
          700,
        ),
        tags: [
          ...(item.tags ?? []).map((tag) => tag.name),
          ...(item.category ? [item.category] : []),
        ].slice(0, 40),
        organizer: "Kaggle",
        image:
          sourceImage(item.thumbnailImageUrl, "https://www.kaggle.com", "logo") ??
          sourceImage(item.imageUrl, "https://www.kaggle.com", "logo") ??
          (item.id
            ? sourceImage(`${kagglePreviewPrefix}${item.id}`, "https://www.kaggle.com")
            : null),
        reward: item.reward ? text(String(item.reward)) : null,
        submissionEndsAt: iso(item.deadline),
        participation: "Online",
        location: "Online submissions; finals vary",
      }),
    );
}
