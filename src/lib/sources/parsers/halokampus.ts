import { load } from "cheerio";
import { z } from "zod";
import { type Competition, competitionSchema } from "../../model";
import { base } from "./shared";

const indonesianMonths: Record<string, number> = {
  jan: 1,
  januari: 1,
  feb: 2,
  februari: 2,
  mar: 3,
  maret: 3,
  apr: 4,
  april: 4,
  mei: 5,
  may: 5,
  jun: 6,
  juni: 6,
  jul: 7,
  juli: 7,
  agu: 8,
  agt: 8,
  agustus: 8,
  aug: 8,
  sep: 9,
  sept: 9,
  september: 9,
  okt: 10,
  oktober: 10,
  oct: 10,
  nov: 11,
  november: 11,
  des: 12,
  desember: 12,
  dec: 12,
};

function indonesianDate(value: string) {
  const match = value
    .replace(/\s+/g, " ")
    .trim()
    .match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
  if (!match) return null;
  const month = indonesianMonths[match[2].toLowerCase()];
  if (!month) return null;
  const date = `${match[3]}-${String(month).padStart(2, "0")}-${match[1].padStart(2, "0")}`;
  return z.iso.date().safeParse(date).success ? date : null;
}

export function parseHaloKampus(html: string, checkedAt: string) {
  const $ = load(html);
  const links = $("a.ttl[href^='/lomba/']");
  if (!links.length && !/0\s+lomba/i.test($.text()))
    throw new Error("HaloKampus listing structure changed");
  const items = new Map<string, Competition>();
  links.each((_, element) => {
    const link = $(element);
    const href = link.attr("href") ?? "";
    const slug = href.match(/^\/lomba\/([a-z0-9-]+)$/)?.[1];
    if (!slug) return;
    const title = link.text().replace(/\s+/g, " ").trim();
    if (!title) return;
    const card = link.closest("article, li, div").parent().closest("article, li, div");
    const root = card.length ? card : link.parent().parent();
    const metaText = link.parent().next("div").text().replace(/\s+/g, " ").trim();
    const metaParts = metaText
      .split("·")
      .map((part) => part.trim())
      .filter(Boolean);
    const organizer = metaParts[0] || "Indonesian organizer";
    const detailText = metaParts.slice(1).join(" · ");
    const fields = new Map<string, string>();
    root.find("span").each((__, span) => {
      const label = $(span).children("span.text-muted").first().text().trim().toLowerCase();
      const val = $(span).children("strong").first().text().replace(/\s+/g, " ").trim();
      if (label && val) fields.set(label, val);
    });
    const biaya = fields.get("biaya") ?? "";
    const entryFee =
      /^gratis\b/i.test(biaya) && !/rp\s*\d|berbayar/i.test(biaya)
        ? "Free"
        : /rp\s*\d|berbayar|\$/i.test(biaya)
          ? "Paid"
          : "Unknown";
    const modeSource = `${metaText} ${root.text()}`;
    const hasOnline = /\b(daring|online)\b/i.test(modeSource);
    const hasOffline = /\b(luring|offline)\b/i.test(modeSource);
    const participation =
      /\bhybrid\b/i.test(modeSource) || (hasOnline && hasOffline)
        ? "Hybrid"
        : hasOnline
          ? "Online"
          : hasOffline
            ? "In person"
            : "Check format";
    let deadline: string | null = null;
    root.find("div").each((__, div) => {
      if (deadline) return;
      if ($(div).text().trim().toLowerCase() === "tenggat") {
        const raw = $(div).next("div").text().trim();
        deadline = indonesianDate(raw);
      }
    });
    const combined = `${title} ${detailText}`;
    const category =
      /\b(ml|machine learning|data science|data analytics|ai|artificial intelligence|deep learning)\b/i.test(
        combined,
      )
        ? "ML / Data science"
        : /\b(kti|lkti|karya tulis|riset|research|ilmiah|olimpiade|mathematics|science|esai|essay)\b/i.test(
              combined,
            )
          ? "Research challenge"
          : "Hackathon";
    const tingkat = fields.get("tingkat");
    const peserta = fields.get("peserta");
    const tags = [
      "Indonesia",
      ...(tingkat ? [tingkat] : []),
      ...(entryFee === "Free" ? ["Gratis"] : []),
    ].slice(0, 40);
    const destination = `https://www.halokampus.net/lomba/${slug}`;
    const item = competitionSchema.parse({
      ...base("halokampus", slug, checkedAt),
      title: title.slice(0, 500),
      url: destination,
      description: (
        detailText ||
        "Indonesian competition listed on HaloKampus. Check the official guidebook for rules, dates, and registration details."
      ).slice(0, 700),
      category,
      tags,
      organizer: organizer.slice(0, 200),
      listedDeadline: deadline,
      participation,
      location:
        participation === "Online"
          ? "Online (Indonesia)"
          : detailText.match(/\bdi\s+([^·,]+)/i)?.[1]?.trim()
            ? `${detailText.match(/\bdi\s+([^·,]+)/i)![1].trim()}, Indonesia`
            : "Indonesia",
      entryFee,
      eligibility: peserta
        ? `${peserta}. Verify official rules and eligibility on HaloKampus.`
        : "Indonesian competition; verify student/general eligibility with the organizer.",
      metadataSource: { name: "HaloKampus", url: destination },
      image: null,
    });
    items.set(item.id, item);
  });
  return [...items.values()];
}
