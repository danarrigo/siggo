import { load } from "cheerio";
import { z } from "zod";
import {
  canonicalUrl,
  competitionSchema,
  deadlineTime,
  type Competition,
  type SourceId,
} from "../model";
import { competitionImageUrl, kagglePreviewPrefix } from "../competition-images";

function sourceImage(value: unknown, base: string, kind: "cover" | "logo" = "cover") {
  const url = competitionImageUrl(value, base);
  return url ? { url, kind } : null;
}

export function text(value: string) {
  const $ = load(value);
  $("script, style").remove();
  return $.text().replace(/\s+/g, " ").trim();
}
export function iso(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  // Only accept explicit timestamps, not ambiguous locale-formatted dates.
  if (!/^\d{4}-\d{2}-\d{2}T/.test(value)) return null;
  const withZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value) ? value : value + "Z";
  const millis = Date.parse(withZone);
  return Number.isFinite(millis) ? new Date(millis).toISOString() : null;
}
function url(value: string, base: string) {
  const parsed = new URL(value, base);
  if (parsed.protocol !== "https:" || parsed.username || parsed.password)
    throw new Error("Invalid source URL");
  return parsed.toString();
}
function base(source: SourceId, id: string | number, checkedAt: string): Competition {
  return {
    id: `${source}:${id}`,
    source,
    title: "",
    url: "https://example.invalid",
    description: "",
    category: "ML / Data science",
    tags: [],
    organizer: "",
    reward: null,
    opensAt: null,
    registrationEndsAt: null,
    submissionEndsAt: null,
    challengeEndsAt: null,
    eventEndsAt: null,
    registrationOpen: null,
    participation: "Check format",
    location: "Check organizer rules",
    entryFee: "Unknown",
    eligibility: "Eligibility for Indonesia is unverified. Check the organizer's rules.",
    lastSeenAt: checkedAt,
  };
}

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

function calendarDate(value: string | null | undefined) {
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

export function parseZindiCalendar(data: unknown, checkedAt: string) {
  return parseOpenCalendar(data, checkedAt, "zindi").items;
}

export const zindiCardSelector =
  "[class^='Competition__container'], [class*=' Competition__container']";

export function parseZindiDirectory(html: string, checkedAt: string) {
  const $ = load(html);
  $("script, style, iframe, form").remove();
  let expected: number | null = null;
  let open = false;
  const items = new Map<string, Competition>();
  $(`h2, ${zindiCardSelector}`).each((_, element) => {
    const node = $(element);
    if (node.is("h2")) {
      const heading = node.text().replace(/\s+/g, " ").trim();
      const count = heading.match(/^Open Challenges:\s*(\d+)$/i);
      if (count) {
        expected = Number(count[1]);
        open = true;
      } else if (/^Past Challenges:/i.test(heading)) open = false;
      return;
    }
    if (!open) return;
    const link = node.find("[class*='Competition__title'] a[href]").first();
    const href = link.attr("href");
    if (!href) throw new Error("Zindi competition link missing");
    const destination = new URL(url(href, "https://zindi.world"));
    const slug = destination.pathname.match(/^\/competitions\/([a-z0-9-]+)\/?$/i)?.[1];
    if (!slug || destination.origin !== "https://zindi.world")
      throw new Error("Unexpected Zindi competition URL");
    const artwork = node
      .find("[class*='Competition__image']")
      .first()
      .attr("style")
      ?.match(/(?:^|;)\s*background-image\s*:\s*url\(\s*(?:"([^"]+)"|'([^']+)'|([^'"\s)]+))\s*\)/i);
    const item = competitionSchema.parse({
      ...base("zindi", slug, checkedAt),
      title: link.text().replace(/\s+/g, " ").trim().slice(0, 500),
      url: `https://zindi.world/competitions/${slug}`,
      description:
        "Public Zindi challenge. Check the official page for task details and participation rules.",
      organizer: "Zindi competition organizers",
      image: sourceImage(artwork?.[1] ?? artwork?.[2] ?? artwork?.[3], "https://zindi.world"),
      reward:
        node.find("[class*='Competition__reward']").first().text().replace(/\s+/g, " ").trim() ||
        null,
    });
    items.set(item.id, item);
  });
  if (expected === null) throw new Error("Zindi directory structure changed");
  return { items: [...items.values()], expected, complete: items.size === expected };
}

function zindiDate(value: string) {
  const raw = value.replace(/\s+/g, " ").trim();
  if (z.iso.datetime({ offset: true }).safeParse(raw).success) return iso(raw);
  if (z.iso.date().safeParse(raw).success) return raw;
  // Zindi's public timeline renders years as YY (the platform launched in 2018).
  const match = raw.match(/^(\d{1,2}) ([A-Za-z]{3}) (\d{2}|\d{4})$/);
  return match
    ? calendarDate(`${match[1]} ${match[2]} ${match[3].length === 2 ? "20" : ""}${match[3]}`)
    : null;
}

export function parseZindiTimeline(html: string) {
  const $ = load(html);
  $("script, style, iframe, form").remove();
  if (!$("[class*='Timeline__container']").length)
    throw new Error("Zindi timeline structure changed");
  const dates: Pick<
    Competition,
    "opensAt" | "registrationEndsAt" | "submissionEndsAt" | "challengeEndsAt" | "eventEndsAt"
  > = {
    opensAt: null,
    registrationEndsAt: null,
    submissionEndsAt: null,
    challengeEndsAt: null,
    eventEndsAt: null,
  };
  const fields: Record<string, keyof typeof dates> = {
    start: "opensAt",
    close: "challengeEndsAt",
    "registration deadline": "registrationEndsAt",
    "submission deadline": "submissionEndsAt",
    "event end": "eventEndsAt",
  };
  let recognized = 0;
  $("[class*='Timeline__child']").each((_, element) => {
    const row = $(element);
    const label = row.find("[class*='Timeline__title']").clone();
    label.find("[class*='Timeline__info']").remove();
    const field = fields[label.text().trim().toLowerCase()];
    if (!field) return; // Results reveal is not an event or submission deadline.
    recognized++;
    const cell = row.find("[class*='Timeline__date']");
    const raw = cell.find("[datetime]").attr("datetime") ?? cell.text().trim();
    if (!raw || /^(?:-|unlisted|ongoing|tba)$/i.test(raw)) return;
    const parsed = zindiDate(raw);
    if (!parsed) throw new Error("Invalid Zindi timeline date");
    dates[field] = parsed;
  });
  if (!recognized) throw new Error("Zindi timeline labels changed");
  const tooltip = $("[class*='tooltip'], [role='tooltip']").text();
  const submission = tooltip.match(/Submission close\s*=\s*(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})\b/i);
  if (submission) {
    const day = calendarDate(`${submission[1]} ${submission[2].slice(0, 3)} ${submission[3]}`);
    if (!day) throw new Error("Invalid Zindi submission date");
    // The public popover clarifies Close as a submission/selection window, not challenge end.
    // Its visible clock has no timezone, so retain only its explicitly published calendar day.
    dates.submissionEndsAt = day;
    dates.challengeEndsAt = null;
  }
  return dates;
}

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

const devEventsJsonLd = z.object({
  "@type": z.union([z.string(), z.array(z.string())]),
  name: z.string().trim().min(1).max(500),
  url: z.string(),
  description: z.string().nullish(),
  startDate: z.string().nullish(),
  endDate: z.string().nullish(),
  eventAttendanceMode: z.string().nullish(),
  location: z
    .union([
      z.string(),
      z.object({
        name: z.string().nullish(),
        address: z
          .union([
            z.string(),
            z.object({
              addressLocality: z.string().nullish(),
              addressCountry: z.string().nullish(),
            }),
          ])
          .nullish(),
      }),
    ])
    .nullish(),
  organizer: z.union([z.string(), z.object({ name: z.string().nullish() })]).nullish(),
});

export function parseDevEvents(html: string, checkedAt: string) {
  const $ = load(html);
  const items = new Map<string, Competition>();
  let recognized = 0;
  $("script[type='application/ld+json']").each((_, element) => {
    let raw: unknown;
    try {
      raw = JSON.parse($(element).text());
    } catch {
      return;
    }
    for (const candidate of Array.isArray(raw) ? raw : [raw]) {
      const parsed = devEventsJsonLd.safeParse(candidate);
      if (!parsed.success) continue;
      recognized++;
      const event = parsed.data;
      let destination: URL;
      try {
        destination = new URL(url(event.url, "https://dev.events"));
      } catch {
        continue;
      }
      // Exclude external sponsored ads and promoted courses that are not hackathon listings.
      if (
        destination.origin !== "https://dev.events" ||
        /^\/courses\//i.test(destination.pathname) ||
        /\bmasterclass\b/i.test(event.name)
      )
        continue;
      const slug = destination.pathname.replace(/^\/+|\/+$/g, "");
      if (!slug) continue;
      const mode = event.eventAttendanceMode ?? "";
      const participation = /OnlineEventAttendanceMode/i.test(mode)
        ? "Online"
        : /OfflineEventAttendanceMode/i.test(mode)
          ? "In person"
          : /MixedEventAttendanceMode/i.test(mode)
            ? "Hybrid"
            : "Check format";
      const loc =
        typeof event.location === "string"
          ? event.location
          : event.location?.name ||
            (typeof event.location?.address === "string"
              ? event.location.address
              : [event.location?.address?.addressLocality, event.location?.address?.addressCountry]
                  .filter(Boolean)
                  .join(", "));
      const organizer =
        typeof event.organizer === "string"
          ? event.organizer
          : event.organizer?.name || "Check organizer rules";
      const opensAt =
        iso(event.startDate) ??
        (event.startDate && z.iso.date().safeParse(event.startDate).success
          ? event.startDate
          : null);
      const eventEndsAt =
        iso(event.endDate) ??
        (event.endDate && z.iso.date().safeParse(event.endDate).success ? event.endDate : null);
      const item = competitionSchema.parse({
        ...base("devevents", slug, checkedAt),
        title: text(event.name),
        url: destination.toString(),
        description: (
          text(event.description ?? "") ||
          "Hackathon listed on dev.events. Check the official event page for rules, registration, and submission cutoffs."
        ).slice(0, 700),
        category: "Hackathon",
        tags: ["hackathon"],
        organizer: text(organizer) || "Check organizer rules",
        opensAt,
        eventEndsAt,
        participation,
        location:
          text(loc || "") || (participation === "Online" ? "Online" : "Check organizer rules"),
        image: null,
      });
      items.set(item.id, item);
    }
  });
  if (!recognized) throw new Error("dev.events listing structure changed");
  return [...items.values()];
}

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
