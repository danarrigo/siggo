import { load } from "cheerio";
import { type Competition, competitionSchema } from "../../model";
import { base, sourceImage, url } from "./shared";

export function parseDrivenDeadline(value: string) {
  const match = value.match(
    /([A-Za-z]+)\.?\s+(\d{1,2}),\s+(\d{4}),\s+(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\.?\s+UTC/i,
  );
  if (!match) return null;
  const months = [
    "jan",
    "feb",
    "mar",
    "apr",
    "may",
    "jun",
    "jul",
    "aug",
    "sep",
    "oct",
    "nov",
    "dec",
  ];
  const month = months.indexOf(match[1].slice(0, 3).toLowerCase());
  if (month < 0) return null;
  const hour = (Number(match[4]) % 12) + (match[6].toLowerCase() === "p" ? 12 : 0);
  return new Date(
    Date.UTC(Number(match[3]), month, Number(match[2]), hour, Number(match[5] ?? 0)),
  ).toISOString();
}
export function parseDrivenData(html: string, checkedAt: string) {
  const $ = load(html);
  const cards = $(".panel-container");
  if (!cards.length) throw new Error("DrivenData listing structure changed");
  const items: Competition[] = [];
  cards.filter(".active-comp").each((_, element) => {
    const card = $(element);
    const link = card.find(".panel-competition-title a");
    const href = link.attr("href");
    if (!href) return;
    const destination = url(href, "https://www.drivendata.org");
    const tags = card
      .find("a[href*='category='], .d-none a")
      .map((_, tag) => $(tag).text().replace(/^#/, "").trim())
      .get();
    const description = card
      .find(".panel-description, .panel-body p, p")
      .map((_, p) => $(p).text().trim())
      .get()
      .filter((p) => p.length > 50)[0];
    const reward = Number(card.attr("data-total_prize_purse"));
    const imageStyle = card.find("a.image").attr("style") ?? "";
    const cover = imageStyle.match(/background-image:\s*url\(\s*['"]?([^'"\)]+)['"]?\s*\)/i)?.[1];
    const image =
      sourceImage(cover, "https://www.drivendata.org") ??
      sourceImage(card.find(".panel-logo img").attr("src"), "https://www.drivendata.org", "logo");
    items.push(
      competitionSchema.parse({
        ...base("drivendata", destination, checkedAt),
        title: link.text().trim(),
        url: destination,
        image,
        description: (
          description ??
          "A data science challenge on DrivenData. See the official page for the task and participation rules."
        ).slice(0, 700),
        tags: [...new Set(tags)].slice(0, 40),
        organizer: "DrivenData",
        reward:
          reward > 0
            ? new Intl.NumberFormat("en-US", {
                style: "currency",
                currency: "USD",
                maximumFractionDigits: 0,
              }).format(reward)
            : null,
        challengeEndsAt: parseDrivenDeadline(card.find(".end-date").attr("title") ?? ""),
        participation: "Online",
        location: "Online submissions; finals vary",
      }),
    );
  });
  return items;
}
