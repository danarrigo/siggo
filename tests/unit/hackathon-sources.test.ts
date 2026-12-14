import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  parseDevEvents,
  parseHackClub,
  parseHaloKampus,
  parseTensorHackOther,
} from "../../src/lib/sources/parsers";
import { collectCatalog, rememberPublicCatalog } from "../../src/lib/sources";
import { tensorHackEntries, tensorHackPage } from "../fixtures/tensorhack";

vi.mock("node:timers/promises", () => ({ setTimeout: vi.fn(async () => {}) }));

const stamp = "2035-11-29T00:00:00.000Z";

beforeEach(() => {
  vi.clearAllMocks();
  rememberPublicCatalog({ competitions: [], sources: [], updatedAt: stamp });
  vi.stubEnv("KAGGLE_API_TOKEN", "");
  vi.stubEnv("KAGGLE_USERNAME", "");
  vi.stubEnv("KAGGLE_KEY", "");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("Hack Club parser", () => {
  it("parses upcoming hackathons with event dates, format, APAC tag, and attribution", () => {
    const items = parseHackClub(
      [
        {
          id: "hc-1",
          name: "Garuda Student Hack",
          website: "https://garudahack.example.org",
          start: "2035-12-20T09:00:00.000Z",
          end: "2035-12-21T18:00:00.000Z",
          city: "Jakarta",
          country: "Indonesia",
          virtual: false,
          hybrid: true,
          apac: true,
          mlhAssociated: false,
        },
        {
          id: "hc-2",
          name: "Global Online Hack",
          website: "https://onlinehack.example.org",
          start: "2035-12-22T00:00:00.000Z",
          end: "2035-12-23T00:00:00.000Z",
          virtual: true,
          hybrid: false,
          apac: false,
        },
        {
          id: "hc-bad",
          name: "Insecure HTTP Hack",
          website: "http://insecure.example.org",
          start: "2035-12-22T00:00:00.000Z",
          end: "2035-12-23T00:00:00.000Z",
        },
      ],
      stamp,
    );
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      id: "hackclub:hc-1",
      source: "hackclub",
      title: "Garuda Student Hack",
      url: "https://garudahack.example.org/",
      category: "Hackathon",
      participation: "Hybrid",
      location: "Jakarta, Indonesia",
      opensAt: "2035-12-20T09:00:00.000Z",
      eventEndsAt: "2035-12-21T18:00:00.000Z",
      submissionEndsAt: null,
      registrationEndsAt: null,
      metadataSource: {
        name: "Hack Club Hackathons",
        url: "https://hackathons.hackclub.com/",
      },
    });
    expect(items[0].tags).toContain("APAC");
    expect(items[1].participation).toBe("Online");
    expect(items[1].location).toBe("Online");
  });
});

describe("dev.events parser", () => {
  it("extracts dev.events JSON-LD hackathons and excludes external sponsored ads", () => {
    const html = `
      <html><body>
        <script type="application/ld+json">
          {"@type":"EducationEvent","name":"Sponsored Course","url":"https://sponsored.example/course","startDate":"2035-12-10","endDate":"2035-12-11","eventAttendanceMode":"https://schema.org/OnlineEventAttendanceMode"}
        </script>
        <script type="application/ld+json">
          {"@type":"EducationEvent","name":"APEX Online Hackathon","url":"https://dev.events/conferences/apex-online-hackathon","startDate":"2035-12-14T00:00:00.000+00:00","endDate":"2035-12-16T00:00:00.000+00:00","eventAttendanceMode":"https://schema.org/OnlineEventAttendanceMode","description":"Build AI tools."}
        </script>
        <script type="application/ld+json">
          {"@type":"Event","name":"Jakarta AI Sprint","url":"https://dev.events/conferences/jakarta-ai-sprint","startDate":"2035-12-20","endDate":"2035-12-21","eventAttendanceMode":"https://schema.org/OfflineEventAttendanceMode","location":{"name":"Jakarta, Indonesia"}}
        </script>
      </body></html>
    `;
    const items = parseDevEvents(html, stamp);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      id: "devevents:conferences/apex-online-hackathon",
      source: "devevents",
      title: "APEX Online Hackathon",
      participation: "Online",
      opensAt: "2035-12-14T00:00:00.000Z",
      eventEndsAt: "2035-12-16T00:00:00.000Z",
    });
    expect(items[1]).toMatchObject({
      participation: "In person",
      location: "Jakarta, Indonesia",
      opensAt: "2035-12-20",
      eventEndsAt: "2035-12-21",
    });
  });

  it("throws when JSON-LD structure is missing", () => {
    expect(() => parseDevEvents("<html><body><h1>Empty</h1></body></html>", stamp)).toThrow();
  });
});

describe("HaloKampus parser", () => {
  it("parses Indonesian competition cards with fees, modes, categories, and Indonesian dates", () => {
    const html = `
      <html><body>
        <h2>2 lomba dan event masih buka</h2>
        <article>
          <div>
            <h3><a class="ttl" href="/lomba/itc-ti-darmajaya-ctf-2035">Cybersecurity (Capture The Flag) Nasional – ITC-TI 2035</a></h3>
            <div class="text-muted">Teknik Informatika IIB Darmajaya · Mahasiswa (tim 1–3 orang) · Nasional, penyisihan daring &amp; final luring di Bandar Lampung</div>
            <div>
              <span><span class="text-muted">Tingkat</span> <strong>Nasional</strong></span>
              <span><span class="text-muted">Peserta</span> <strong>Tim 1–3 mahasiswa</strong></span>
              <span><span class="text-muted">Biaya</span> <strong>Rp100.000/tim</strong></span>
            </div>
          </div>
          <div>
            <div>
              <div class="text-muted">Tenggat</div>
              <div>22 Des 2035</div>
            </div>
          </div>
        </article>
        <article>
          <div>
            <h3><a class="ttl" href="/lomba/gdgoc-ipb-ai-challenge-2036">GDGoC IPB AI &amp; Data Science Challenge 2036</a></h3>
            <div class="text-muted">GDGoC IPB · Mahasiswa &amp; Umum · Online</div>
            <div>
              <span><span class="text-muted">Tingkat</span> <strong>Nasional</strong></span>
              <span><span class="text-muted">Biaya</span> <strong>Gratis</strong></span>
            </div>
          </div>
          <div>
            <div>
              <div class="text-muted">Tenggat</div>
              <div>15 Jan 2036</div>
            </div>
          </div>
        </article>
      </body></html>
    `;
    const items = parseHaloKampus(html, stamp);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      id: "halokampus:itc-ti-darmajaya-ctf-2035",
      source: "halokampus",
      title: "Cybersecurity (Capture The Flag) Nasional – ITC-TI 2035",
      url: "https://www.halokampus.net/lomba/itc-ti-darmajaya-ctf-2035",
      organizer: "Teknik Informatika IIB Darmajaya",
      category: "Hackathon",
      participation: "Hybrid",
      entryFee: "Paid",
      listedDeadline: "2035-12-22",
      location: "Bandar Lampung, Indonesia",
    });
    expect(items[0].tags).toContain("Indonesia");
    expect(items[1]).toMatchObject({
      category: "ML / Data science",
      participation: "Online",
      entryFee: "Free",
      listedDeadline: "2036-01-15",
      location: "Online (Indonesia)",
    });
    expect(items[1].tags).toContain("Gratis");
  });

  it("allows an explicit zero-listing page and throws on broken structure", () => {
    expect(
      parseHaloKampus("<html><body><h2>0 lomba dan event masih buka</h2></body></html>", stamp),
    ).toEqual([]);
    expect(() => parseHaloKampus("<html><body><h1>Error</h1></body></html>", stamp)).toThrow();
  });
});

describe("TensorHack non-Devpost board parser and shared fetch", () => {
  it("imports non-Devpost hackathons and skips direct-source prefixes", () => {
    const html = tensorHackPage(
      [
        ...tensorHackEntries,
        { id: "mlh-duplicate", name: "MLH Event", deadline: "2035-12-10" },
        { id: "kaggle-duplicate", name: "Kaggle Event", deadline: "2035-12-10" },
        { id: "hackclub-duplicate", name: "Hack Club Event", deadline: "2035-12-10" },
        { id: "luma-jakarta-ai", name: "Jakarta AI Hackathon", deadline: "2035-12-15" },
        { id: "devfolio-sea-hack", name: "SEA Builder Hack", deadline: "2035-12-20" },
      ],
      [{ id: "luma-jakarta-ai", url: "https://luma.com/jakarta-ai?utm_source=th" }],
    );
    const result = parseTensorHackOther(html, stamp);
    expect(result.items).toHaveLength(2);
    expect(result.items[0]).toMatchObject({
      id: "tensorhack:luma-jakarta-ai",
      source: "tensorhack",
      title: "Jakarta AI Hackathon",
      url: "https://luma.com/jakarta-ai",
      listedDeadline: "2035-12-15",
      metadataSource: {
        name: "TensorHack",
        url: "https://tensorhack.com/hackathons/luma-jakarta-ai",
      },
    });
    expect(result.items[1].url).toBe("https://tensorhack.com/hackathons/devfolio-sea-hack");
  });

  it("shares a single TensorHack board request between Devpost and TensorHack sources", async () => {
    const html = tensorHackPage([
      ...tensorHackEntries,
      { id: "luma-jakarta-ai", name: "Jakarta AI Hackathon", deadline: "2035-12-15" },
    ]);
    const urls: string[] = [];
    vi.stubGlobal("fetch", async (input: string) => {
      urls.push(input);
      if (input === "https://tensorhack.com/robots.txt")
        return new Response("User-agent: *\nAllow: /hackathons\n", { status: 200 });
      if (input === "https://tensorhack.com/hackathons") return new Response(html, { status: 200 });
      return new Response("Unavailable", { status: 503 });
    });
    const catalog = await collectCatalog();
    expect(urls.filter((u) => u === "https://tensorhack.com/hackathons")).toHaveLength(1);
    expect(urls.filter((u) => u === "https://tensorhack.com/robots.txt")).toHaveLength(1);
    expect(catalog.sources.find((s) => s.id === "devpost")?.count).toBe(2);
    expect(catalog.sources.find((s) => s.id === "tensorhack")?.count).toBe(1);
    expect(catalog.sources.find((s) => s.id === "tensorhack")?.state).toBe("partial");
  });
});
