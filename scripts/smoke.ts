import { adapter, uniqueLinks, pdfText } from "../packages/scraper/index.js";
import { fetchPage, closeHttp } from "../packages/scraper/http.js";
const slug = process.argv[2] ?? "isro";
const src = adapter(slug),
  delay = slug === "prs" ? 10000 : 3000;
try {
  const bytes = await fetchPage(src.list[0], delay);
  const links = uniqueLinks(await src.discover(bytes.toString()));
  if (!links.length) throw Error("No articles discovered");
  const first = links[0];
  const doc = await fetchPage(first.url, delay);
  const record = src.extract(
    first.pdf ? await pdfText(doc) : doc.toString(),
    first,
  );
  console.log({
    slug,
    count: links.length,
    published: record.published,
    characters: record.content.length,
  });
} finally {
  await closeHttp();
}
