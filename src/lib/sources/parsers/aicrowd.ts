import { load } from "cheerio";
import { type Competition, competitionSchema } from "../../model";
import { base, sourceImage, text, url } from "./shared";

export function parseAIcrowd(html: string, checkedAt: string) {
  const $ = load(html);
  if (!$("#challenges-div").length) throw new Error("AIcrowd listing structure changed");
  const items: Competition[] = [];
  const cards = $(".card-challenge");
  cards.each((_, element) => {
    const card = $(element);
    const badge = card.find(".card-img-overlay .badge").text();
    if (/completed|ended|closed|draft/i.test(badge)) return;
    const upcoming = /starting soon/i.test(badge);
    const link = card.find(".card-title a");
    const href = link.attr("href");
    if (!href) return;
    const destination = url(href, "https://www.aicrowd.com");
    items.push(
      competitionSchema.parse({
        ...base("aicrowd", destination.split("/").at(-1) ?? destination, checkedAt),
        title: text(link.text()),
        url: destination,
        description: (
          text(card.find(".card-text").text()) ||
          (upcoming
            ? "Starting soon on AIcrowd. Check the official page for the opening date and participation rules."
            : "An AIcrowd challenge. Check the official page for current rounds and participation rules.")
        ).slice(0, 700),
        image: sourceImage(
          card.find(".image-wrapper img.card-img").first().attr("src"),
          "https://www.aicrowd.com",
        ),
        category: "Research challenge",
        tags: [
          ...card
            .find(".category-group .badge")
            .map((_, node) => $(node).text().trim().replace(/^#/, "").replaceAll("_", " "))
            .get(),
          ...(upcoming ? ["upcoming"] : []),
        ].slice(0, 40),
        organizer: card.find(".card-footer span").text().trim() || "AIcrowd community",
        reward: text(card.find(".prize-item-cash").text()) || null,
        participation: "Online",
        location: "Online submissions; finals vary",
      }),
    );
  });
  return { items, empty: cards.length === 0 };
}
