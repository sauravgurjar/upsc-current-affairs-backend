import { load } from "cheerio";
import Parser from "rss-parser";
import { Request } from "crawlee";
import { clean } from "../shared/index.js";
import { target } from "./http.js";
export type Link = {
  url: string;
  title: string;
  original: string;
  pdf?: boolean;
  date?: string;
};
export type Extract = {
  title: string;
  content: string;
  published: string | null;
  modified: string | null;
  author: string | null;
  category: string;
};
export interface SourceAdapter {
  list: string[];
  discover(raw: string): Promise<Link[]>;
  extract(raw: string, link: Link): Extract;
}
export function pibDate(text: string) {
  const m = text.match(/(\d{1,2} [A-Z]{3} \d{4}) (\d{1,2}:\d\d)\s*(AM|PM)/i);
  if (!m) throw Error("Missing PIB time");
  return new Date(m[1] + " " + m[2] + " " + m[3] + " GMT+0530").toISOString();
}
export class PIB implements SourceAdapter {
  list = [1, 2].map(
    (n) => "https://www.pib.gov.in/RssMain.aspx?ModId=6&Lang=" + n + "&Regid=3",
  );
  async discover(raw: string) {
    const feed = await new Parser().parseString(raw.replace(/^\ufeff/, ""));
    return feed.items.flatMap(({ link, title }) => {
      if (
        !link ||
        !title ||
        !/^https:\/\/(www\.)?pib\.gov\.in\/PressReleaseIframePage\.aspx\?PRID=\d+$/i.test(
          link,
        )
      )
        return [];
      return [
        {
          url: target(link.replace("://pib.", "://www.pib.")).href,
          title: clean(title),
          original: link,
        },
      ];
    });
  }
  extract(raw: string) {
    const $ = load(raw);
    $("script,style,iframe,noscript").remove();
    const title = clean($("#Titleh2").text()),
      date = clean($("#PrDateTime").text());
    if (!title) throw Error("No release");
    return {
      title,
      published: pibDate(date),
      modified: null,
      author: date.split(" by ")[1] ?? null,
      category: "PIB release",
      content: clean($("#PrDateTime").nextAll("p").slice(0, 3).text()).slice(
        0,
        1600,
      ),
    };
  }
}
export class PRS implements SourceAdapter {
  list = ["https://prsindia.org/policy/monthly-policy-review"];
  async discover(raw: string) {
    const $ = load(raw);
    return $('h3 a[href^="/policy/monthly-policy-review/"]')
      .toArray()
      .map((a) => {
        const url = target(new URL($(a).attr("href")!, this.list[0]).href).href;
        return {
          url,
          original: url,
          title: "Monthly Policy Review " + clean($(a).text()),
        };
      });
  }
  extract(raw: string, link: Link) {
    const $ = load(raw),
      body = $("#block-system-main .view-content");
    if (
      !/reproduce or redistribute this report for non-commercial purposes/i.test(
        clean(body.text()),
      )
    )
      throw Error("Check PRS licence");
    const modified = $('meta[property="og:updated_time"]').attr("content");
    return {
      title: link.title,
      published: null,
      modified: modified
        ? new Date(modified + " GMT+0530").toISOString()
        : null,
      author: "PRS Legislative Research",
      category: "Policy review",
      content: clean(
        body
          .find("p")
          .slice(0, 40)
          .map((_, p) => $(p).text())
          .get()
          .join(" "),
      ),
    };
  }
}
export function adapter(slug: string): SourceAdapter {
  if (slug === "isro") return new ISRO();
  if (slug === "pib" && process.env.PIB_APPROVED === "true") return new PIB();
  if (slug === "prs" && process.env.PRS_NONCOMMERCIAL === "true")
    return new PRS();
  throw Error("Source not approved");
}
export function uniqueLinks(links: Link[]) {
  return [
    ...new Map(
      links.map((l) => [new Request({ url: l.url }).uniqueKey, l]),
    ).values(),
  ];
}
export async function pdfText(bytes: Buffer) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await getDocument({ data: new Uint8Array(bytes) }).promise;
  try {
    const pages: string[] = [];
    for (let i = 1; i <= Math.min(doc.numPages, 100); i++) {
      const page = await doc.getPage(i);
      pages.push(
        (await page.getTextContent()).items
          .map((x) => ("str" in x ? x.str : ""))
          .join(" "),
      );
    }
    return clean(pages.join(" "));
  } finally {
    await doc.destroy();
  }
}
export class ISRO implements SourceAdapter {
  list = ["https://www.isro.gov.in/Press.html"];
  async discover(raw: string) {
    const $ = load(raw);
    return $('td[class^="title"] a[href]')
      .toArray()
      .flatMap((a) => {
        const href = $(a).attr("href")!;
        if (
          !/^[\w.-]+\.html$/i.test(href) &&
          !/^\/media_isro\/pdf\/[\w/-]+\.pdf$/i.test(href)
        )
          return [];
        const url = target(new URL(href, this.list[0]).href).href;
        const date = clean($(a).closest("tr").find('td[class^="date"]').text());
        const ts = Date.parse(date.replaceAll(",", " ") + " 00:00 GMT+0530");
        return Number.isFinite(ts)
          ? [
              {
                url,
                original: url,
                title: clean($(a).text()),
                date: new Date(ts).toISOString(),
                pdf: /\.pdf$/i.test(href),
              },
            ]
          : [];
      });
  }
  extract(raw: string, link: Link) {
    const $ = load(raw);
    const content = link.pdf
      ? raw
      : clean(
          $("p.pageContent")
            .map((_, p) => $(p).text())
            .get()
            .join(" "),
        );
    if (!content) throw Error("No ISRO content");
    return {
      title: link.title,
      content: content.slice(0, 8000),
      published: link.date ?? null,
      modified: null,
      author: "ISRO",
      category: "Space",
    };
  }
}
