import { load } from "cheerio";
import { z } from "zod";
import { type Competition, competitionSchema } from "../../model";
import { base } from "./shared";

function tensorHackListing(value: string, devpostOnly = true) {
  try {
    const target = new URL(value, "https://tensorhack.com");
    const pattern = devpostOnly
      ? /^\/hackathons\/(devpost-[a-z0-9-]+)$/
      : /^\/hackathons\/([a-z0-9-]+)$/;
    const id = target.pathname.match(pattern)?.[1];
    return target.origin === "https://tensorhack.com" &&
      !target.username &&
      !target.password &&
      !target.search &&
      !target.hash &&
      id
      ? { id, url: target.toString() }
      : null;
  } catch {
    return null;
  }
}

function externalEventLink(value: string) {
  try {
    const target = new URL(value);
    if (
      target.protocol !== "https:" ||
      target.username ||
      target.password ||
      target.port ||
      target.hostname === "devpost.com" ||
      target.hostname.endsWith(".devpost.com")
    )
      return null;
    target.search = "";
    target.hash = "";
    return target.toString();
  } catch {
    return null;
  }
}

function devpostEventLink(value: string) {
  try {
    const target = new URL(value);
    const subdomain = target.hostname.match(/^([a-z0-9-]+)\.devpost\.com$/)?.[1];
    const event =
      subdomain &&
      !["www", "info", "help", "support", "blog", "api", "secure"].includes(subdomain) &&
      target.pathname === "/";
    if (
      target.protocol !== "https:" ||
      target.username ||
      target.password ||
      target.port ||
      (!event &&
        !(
          target.hostname === "devpost.com" &&
          /^\/hackathons\/[a-z0-9-]+\/?$/i.test(target.pathname)
        ))
    )
      return null;
    target.search = "";
    target.hash = "";
    return target.toString();
  } catch {
    return null;
  }
}

const tensorHackRow = z.object({
  id: z
    .string()
    .regex(/^devpost-[a-z0-9-]+$/)
    .max(200),
  name: z.string().trim().min(1).max(500),
  deadline: z.union([z.iso.date(), z.literal("OPEN"), z.literal("TBA")]).nullish(),
});

const tensorHackAnyRow = z.object({
  id: z
    .string()
    .regex(/^[a-z0-9-]+$/)
    .max(200),
  name: z.string().trim().min(1).max(500),
  org: z.string().trim().max(200).nullish(),
  deadline: z.union([z.iso.date(), z.literal("OPEN"), z.literal("TBA")]).nullish(),
  mode: z.string().nullish(),
  location: z.string().trim().max(200).nullish(),
  tags: z.array(z.string().max(100)).max(40).nullish(),
});

const tensorHackDirectPrefixes = ["devpost-", "mlh-", "kaggle-", "hackclub-"] as const;

function extractTensorHackBoard(html: string, devpostOnly: boolean) {
  if (html.length > 2_000_000) throw new Error("TensorHack page exceeds size limit");
  const $ = load(html);
  if (!/hackathon/i.test($("h1").text())) throw new Error("TensorHack directory structure changed");
  const listings = new Map<string, string>();
  $("a[href]").each((_, element) => {
    const listing = tensorHackListing($(element).attr("href") ?? "", devpostOnly);
    if (listing) listings.set(listing.id, listing.url);
  });
  const official = new Map<string, string>();
  let collection = false;
  $("script[type='application/ld+json']").each((_, element) => {
    let roots: unknown;
    try {
      roots = JSON.parse($(element).text());
    } catch {
      return;
    }
    for (const root of Array.isArray(roots) ? roots : [roots]) {
      const parsed = z
        .object({
          "@type": z.literal("CollectionPage"),
          mainEntity: z.object({ itemListElement: z.array(z.unknown()) }),
        })
        .safeParse(root);
      if (!parsed.success) continue;
      collection = true;
      for (const entry of parsed.data.mainEntity.itemListElement) {
        const ref = z
          .object({ item: z.object({ url: z.string(), significantLink: z.string() }) })
          .safeParse(entry);
        if (!ref.success) continue;
        const listing = tensorHackListing(ref.data.item.url, devpostOnly);
        const destination = devpostOnly
          ? devpostEventLink(ref.data.item.significantLink)
          : externalEventLink(ref.data.item.significantLink);
        if (listing && destination && listings.has(listing.id))
          official.set(listing.id, destination);
      }
    }
  });
  // Read the public page's JSON serialization only. Never evaluate scripts or call /api/.
  let stream = "";
  $("script:not([src]):not([type])").each((_, element) => {
    const match = $(element)
      .text()
      .trim()
      .match(/^self\.__next_f\.push\((\[[\s\S]*\])\);?$/);
    if (!match) return;
    try {
      const chunk = JSON.parse(match[1]);
      if (Array.isArray(chunk) && chunk[0] === 1 && typeof chunk[1] === "string")
        stream += chunk[1];
    } catch {
      /* Unrelated scripts are not data. */
    }
  });
  let rows: unknown[] | undefined;
  for (const line of stream.split("\n")) {
    const match = line.match(/^[a-f0-9]+:(\[[\s\S]*)$/i);
    if (!match) continue;
    try {
      const frame = JSON.parse(match[1]);
      if (!Array.isArray(frame) || frame[0] !== "$" || !frame[3] || typeof frame[3] !== "object")
        continue;
      const candidate = frame[3].items;
      if (
        Array.isArray(candidate) &&
        (!candidate.length ||
          candidate.some(
            (row) =>
              row && typeof row === "object" && "id" in row && "name" in row && "deadline" in row,
          )) &&
        (!rows || candidate.length > rows.length)
      )
        rows = candidate;
    } catch {
      /* Other Flight record types do not contain listing rows. */
    }
  }
  if (!collection || !rows || rows.length > 10_000)
    throw new Error("TensorHack listing data changed");
  return { listings, official, rows };
}

export function parseTensorHack(html: string, checkedAt: string) {
  const { listings, official, rows } = extractTensorHackBoard(html, true);
  const items = new Map<string, Competition>();
  let skipped = 0;
  for (const raw of rows) {
    if (
      !raw ||
      typeof raw !== "object" ||
      !("id" in raw) ||
      typeof raw.id !== "string" ||
      !raw.id.startsWith("devpost-")
    )
      continue;
    const parsed = tensorHackRow.safeParse(raw);
    if (!parsed.success || !listings.has(raw.id)) {
      skipped++;
      continue;
    }
    const row = parsed.data;
    const listing = listings.get(row.id)!;
    const deadline =
      row.deadline && z.iso.date().safeParse(row.deadline).success ? row.deadline : null;
    const item = competitionSchema.parse({
      ...base("devpost", `tensorhack:${row.id.slice(8)}`, checkedAt),
      title: row.name.replace(/\s+/g, " ").trim(),
      url: official.get(row.id) ?? listing,
      metadataSource: { name: "TensorHack", url: listing },
      listedDeadline: deadline,
      description:
        "Devpost-listed opportunity discovered through TensorHack. Verify the official rules and timeline before entering.",
      category: "Hackathon",
      organizer: "Check organizer rules",
      image: null,
    });
    items.set(item.id, item);
  }
  return { items: [...items.values()], skipped };
}

export function parseTensorHackOther(html: string, checkedAt: string) {
  const { listings, official, rows } = extractTensorHackBoard(html, false);
  const items = new Map<string, Competition>();
  let skipped = 0;
  for (const raw of rows) {
    if (!raw || typeof raw !== "object" || !("id" in raw) || typeof raw.id !== "string") continue;
    const id = raw.id;
    if (tensorHackDirectPrefixes.some((prefix) => id.startsWith(prefix))) continue;
    const parsed = tensorHackAnyRow.safeParse(raw);
    if (!parsed.success || !listings.has(id)) {
      skipped++;
      continue;
    }
    const row = parsed.data;
    const listing = listings.get(row.id)!;
    const deadline =
      row.deadline && z.iso.date().safeParse(row.deadline).success ? row.deadline : null;
    const mode = row.mode?.toUpperCase();
    const participation =
      mode === "ONLINE"
        ? "Online"
        : mode === "IN-PERSON" || mode === "OFFLINE"
          ? "In person"
          : mode === "HYBRID"
            ? "Hybrid"
            : "Check format";
    const item = competitionSchema.parse({
      ...base("tensorhack", row.id, checkedAt),
      title: row.name.replace(/\s+/g, " ").trim(),
      url: official.get(row.id) ?? listing,
      metadataSource: { name: "TensorHack", url: listing },
      listedDeadline: deadline,
      description:
        "Hackathon discovered through TensorHack. Verify the official rules, dates, and eligibility before entering.",
      category: "Hackathon",
      tags: (row.tags ?? [])
        .map((tag) => tag.trim())
        .filter((tag) => tag && tag !== "EVENT-DATE")
        .slice(0, 40),
      organizer: row.org || "Check organizer rules",
      participation,
      location: row.location || (participation === "Online" ? "Online" : "Check organizer rules"),
      image: null,
    });
    items.set(item.id, item);
  }
  return { items: [...items.values()], skipped };
}
