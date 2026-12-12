import { it, expect, vi, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import {
  PIB,
  ISRO,
  PRS,
  pibDate,
  adapter,
  uniqueLinks,
} from "../../packages/scraper/index.js";
import { target } from "../../packages/scraper/http.js";
import {
  normalize,
  hash,
  sameEvent,
  dateIST,
} from "../../packages/shared/index.js";
import { score } from "../../packages/syllabus/index.js";
import { mcq, infer } from "../../packages/ai/index.js";
import { env } from "../../packages/config/index.js";
import { filters } from "../../packages/search/index.js";
import { vector } from "../../packages/database/index.js";
afterEach(() => vi.unstubAllGlobals());
it("parses a Hindi release without executable nodes", () => {
  const release = new PIB().extract(
    readFileSync("tests/fixtures/release.html", "utf8"),
  );
  expect(release.content).toBe("आर्थिक विकास");
  expect(release.published).toBe("2025-12-31T18:35:00.000Z");
  expect(dateIST(new Date(release.published))).toBe("2026-01-01");
  expect(() => pibDate("bad")).toThrow();
});
it("rejects feed links to arbitrary hosts and merges duplicates", async () => {
  const item =
    "<item><title>भारत</title><link>https://pib.gov.in/PressReleaseIframePage.aspx?PRID=42</link></item>";
  const links = await new PIB().discover(
    '<rss version="2.0"><channel>' +
      item +
      item +
      item.replace("pib.gov.in", "example.com") +
      "</channel></rss>",
  );
  expect(uniqueLinks(links)).toHaveLength(1);
});
it("parses dated ISRO releases and excludes off-domain links", async () => {
  const links = await new ISRO().discover(
    '<table><tr><td class="title2026"><a href="a.html">Release</a><a href="//example.org/a.html">bad</a></td><td class="date2026">January 12, 2026</td></tr></table>',
  );
  expect(links).toHaveLength(1);
  expect(links[0].date).toBe("2026-01-11T18:30:00.000Z");
});
it("requires a PRS redistribution notice", () =>
  expect(() =>
    new PRS().extract("<p>Text</p>", { title: "a", url: "", original: "" }),
  ).toThrow());
it.each([
  "https://localhost",
  "http://prsindia.org",
  "https://user@prsindia.org",
  "https://www.isro.gov.in.evil.org",
  "https://127.0.0.1",
  "https://prsindia.org:3000",
])("blocks %s", (url) => expect(() => target(url)).toThrow());
it("rejects unapproved sources", () =>
  expect(() => adapter("drishti")).toThrow());
it("keeps Hindi marks and normalizes duplicate titles", () => {
  expect(normalize("  नई\u200b  नीति!")).toBe("नई नीति");
  expect(hash(normalize("INDIA policy."))).toBe(hash("india policy"));
  expect(sameEvent("Budget plan 2026", "budget plan 2026")).toBe(true);
  expect(sameEvent("Budget 2025", "Budget 2026", 1)).toBe(false);
});
it("computes the weighted heuristic and exclusions", () => {
  expect(score([1, 0, 1, 1, 1, 1])).toEqual({
    score: 80,
    importance: "Highly Important",
  });
  expect(score([1, 1, 1, 1, 1, 1], true).score).toBe(0);
});
it("rejects unsafe filters and invalid vectors", () => {
  expect(filters.safeParse({ sortBy: "DROP TABLE" }).success).toBe(false);
  expect(
    filters.safeParse({ minRelevance: 60, maxRelevance: 50 }).success,
  ).toBe(false);
  expect(() => vector([NaN])).toThrow();
});
it("rejects invented evidence from mocked Ollama", async () => {
  const old = env.LIGHT;
  env.LIGHT = "false";
  try {
    const result = {
      question: "Question",
      options: ["a", "b", "c", "d"],
      answer: 1,
      explanation: "why",
      evidence: "unsupported quotation",
    };
    expect(mcq.safeParse({ ...result, answer: 4 }).success).toBe(false);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ response: JSON.stringify(result) })),
    );
    expect(await infer(mcq, "test", "different evidence")).toBeNull();
    expect(await infer(mcq, "test", result.evidence)).toEqual(result);
  } finally {
    env.LIGHT = old;
  }
});
