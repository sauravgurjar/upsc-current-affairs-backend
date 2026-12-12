import type { Task, Stage } from "../../packages/shared/jobs.js";
import { queue, enqueue } from "../../packages/shared/jobs.js";
import { adapter, pdfText, uniqueLinks } from "../../packages/scraper/index.js";
import { fetchPage } from "../../packages/scraper/http.js";
import {
  db,
  json,
  nearest,
  saveVector,
} from "../../packages/database/index.js";
import { cluster, store } from "../../packages/database/articles.js";
import { dateIST, hash, midnight } from "../../packages/shared/index.js";
import { log, env } from "../../packages/config/index.js";
import { classify } from "../../packages/syllabus/index.js";
import {
  articleText,
  infer,
  notes,
  mcq,
  mains,
  embed,
} from "../../packages/ai/index.js";
import { z } from "zod";
async function collect(stage: Stage, t: Task, run: string) {
  if (!t.sourceId) {
    for (const s of await db.source.findMany({ where: { enabled: true } }))
      await enqueue("discover", { ...t, sourceId: s.id });
    return;
  }
  const sourceId = t.sourceId;
  const s = await db.source.findUniqueOrThrow({
    where: { id: sourceId },
    include: { sourceConfiguration: true, scraperCheckpoint: true },
  });
  if (!s.enabled) return;
  const src = adapter(s.slug);
  const interval = z
    .object({ intervalMs: z.number().min(2000) })
    .parse(s.sourceConfiguration?.settings).intervalMs;
  if (stage === "discover") {
    let through = new Date();
    await db.scrapingJob.upsert({
      where: { run },
      create: { sourceId, run, status: "running" },
      update: { status: "running" },
    });
    const links = [];
    for (const url of src.list)
      links.push(
        ...(await src.discover((await fetchPage(url, interval)).toString())),
      );
    if (!links.length) throw Error("Empty listing");
    const found = uniqueLinks(links);
    if (s.slug === "isro")
      through = new Date(Math.max(...found.map((l) => Date.parse(l.date!))));
    for (const link of !s.scraperCheckpoint && !t.startDate && s.slug === "isro"
      ? found.slice(0, 3)
      : found) {
      if (
        s.scraperCheckpoint &&
        link.date &&
        !t.startDate &&
        +new Date(link.date) < +s.scraperCheckpoint.through - 2 * 86400000
      )
        continue;
      if (link.date && outside(t, link.date)) continue;
      await enqueue(
        link.pdf ? "pdf" : "scrape",
        { ...t, link },
        t.startDate ? 10 : 5,
      );
    }
    if (!t.startDate)
      await db.scraperCheckpoint.upsert({
        where: { sourceId },
        create: { sourceId, through },
        update: { through },
      });
    await db.scrapingJob.update({
      where: { run },
      data: { status: "discovered" },
    });
    return;
  }
  const link = t.link!;
  if (stage === "normalize") {
    const r = t.record!;
    if (outside(t, r.published ?? r.modified)) return;
    const a = await store(sourceId, link, r);
    if (a.status === "pending")
      await enqueue("duplicate", { articleId: a.id, revision: a.hash });
    return;
  }
  const bytes = await fetchPage(link.url, interval);
  const record = src.extract(
    stage === "pdf" ? await pdfText(bytes) : bytes.toString(),
    link,
  );
  return enqueue("normalize", { ...t, record });
}
function outside(t: Task, date: string | null) {
  if (!date) return Boolean(t.startDate || t.endDate);
  const d = dateIST(new Date(date));
  return Boolean(
    (t.startDate && d < t.startDate) || (t.endDate && d > t.endDate),
  );
}
async function compile(t: Task) {
  const start = midnight(t.endDate ?? dateIST()),
    end = new Date(+start + 86400000);
  if (t.period === "weekly") start.setUTCDate(start.getUTCDate() - 6);
  if (t.period === "monthly")
    start.setTime(+midnight(dateIST(start).slice(0, 8) + "01"));
  const rows = await db.article.findMany({
    where: { status: "published", published: { gte: start, lt: end } },
    orderBy: { articleRelevanceScore: { score: "desc" } },
    select: {
      id: true,
      title: true,
      canonical: true,
      articleSummary: true,
      articleRelevanceScore: true,
    },
  });
  const data = { start, end, payload: json(rows) };
  const input = { where: { start }, create: data, update: data };
  if (t.period === "daily") return db.dailyCompilation.upsert(input);
  if (t.period === "weekly") return db.weeklyCompilation.upsert(input);
  return db.monthlyCompilation.upsert(input);
}
export async function processTask(stage: Stage, t: Task, run: string) {
  if (stage === "compile") return compile(t);
  if (stage === "recovery") {
    const job = await queue(t.queue!).getJob(t.failed!);
    if (!job) throw Error("No failed job");
    return job.retry();
  }
  if (!t.articleId) return collect(stage, t, run);
  const articleId = t.articleId;
  const a = await db.article.findUniqueOrThrow({ where: { id: articleId } });
  if (t.revision && a.hash !== t.revision) return;
  const text = a.title + "\n" + (a.content ?? "");
  if (stage === "duplicate") {
    if (await cluster(a)) await enqueue("embed", t);
    return;
  }
  if (stage === "embed") {
    const v = await embed(articleText(a.title, a.content)).catch(() => {
      log.warn({ articleId }, "Embedding unavailable, using rules");
      return null;
    });
    if (v) {
      const row = await db.articleEmbedding.upsert({
        where: { articleId },
        create: { articleId, model: env.EMBED_MODEL },
        update: { model: env.EMBED_MODEL },
      });
      await saveVector("article", row.id, v);
      const neighbors = await nearest("article", v);
      const ids = await db.articleEmbedding.findMany({
        where: { id: { in: neighbors.map((n) => n.id) } },
      });
      if (
        !(await cluster(
          a,
          ids.map((i) => ({
            id: i.articleId,
            similarity: neighbors.find((n) => n.id === i.id)!.similarity,
          })),
        ))
      )
        return;
    }
    return enqueue("classify", t);
  }
  if (stage === "classify") {
    const [row] = await db.$queryRaw<
      { v: string }[]
    >`SELECT vector::text v FROM article_embeddings WHERE "articleId"=${articleId}::uuid`;
    if (await classify(articleId, text, row ? JSON.parse(row.v) : null))
      await enqueue("summary", t);
    return;
  }
  if (a.status !== "published") return;
  const model = env.MODEL;
  if (stage === "summary") {
    const prev = await db.articleSummary.findUnique({ where: { articleId } });
    const generated = await infer(
      notes,
      "Produce UPSC study notes in English (en) and Hindi (hi).",
      text,
      articleId,
    );
    if (!generated && prev && prev.model !== "extractive") return;
    const payload = json({
      ...(generated ?? {
        status: "insufficient_information",
        excerpt: a.description,
      }),
      references: [{ articleId, url: a.canonical }],
      topics: await db.articleSyllabusMapping.findMany({
        where: { articleId },
        include: { topic: true },
      }),
      verifiedPYQs: await db.articlePyqMapping.findMany({
        where: { articleId },
        include: { pyq: true },
      }),
    });
    const data = { payload, model: generated ? model : "extractive" };
    await db.articleSummary.upsert({
      where: { articleId },
      create: { articleId, ...data },
      update: data,
    });
    if (generated)
      for (const kind of ["mcq", "mains"] as const) await enqueue(kind, t);
    return;
  }
  const fingerprint = hash(articleId + a.hash + stage);
  if (stage === "mcq") {
    if (await db.practiceMcq.findUnique({ where: { fingerprint } })) return;
    const res = await infer(
      mcq,
      "Write one bilingual UPSC practice MCQ. Zero-based answer index. Include both languages in each string.",
      text,
      articleId,
    );
    if (res && new Set(res.options).size === 4) {
      const { answer, ...rest } = res;
      await db.practiceMcq.createMany({
        data: [{ articleId, fingerprint, answer, payload: json(rest) }],
        skipDuplicates: true,
      });
      return;
    }
  } else if (stage === "mains") {
    if (await db.mainsQuestion.findUnique({ where: { fingerprint } })) return;
    const res = await infer(
      mains,
      "Write one bilingual analytical UPSC practice question and outline.",
      text,
      articleId,
    );
    if (res) {
      await db.mainsQuestion.createMany({
        data: [{ articleId, fingerprint, payload: json(res) }],
        skipDuplicates: true,
      });
      return;
    }
  }
  throw Error("Generation unavailable");
}
