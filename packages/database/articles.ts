import { db, json } from "./index.js";
import { hash, normalize, sameEvent } from "../shared/index.js";
import type { Extract, Link } from "../scraper/index.js";
import type { Article } from "@prisma/client";
export async function store(sourceId: string, link: Link, r: Extract) {
  const { title, content } = r;
  const data = {
    ...r,
    sourceId,
    canonical: link.url,
    original: link.original,
    normalized: normalize(title).slice(0, 500),
    language: /[\u0900-\u097f]/.test(title + content) ? "hi" : "en",
    description: content.slice(0, 350),
    keywords: [
      ...new Set(
        normalize(title)
          .split(" ")
          .filter((w) => w.length >= 4),
      ),
    ].slice(0, 15),
    hash: hash(normalize(content || title)),
    scraped: new Date(),
    status: "pending",
  };
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${link.url}))`;
    const prev = await tx.article.findUnique({
      where: { canonical: link.url },
    });
    if (prev?.hash === data.hash && prev.title === title) return prev;
    const article = await tx.article.upsert({
      where: { canonical: link.url },
      create: data,
      update: data,
    });
    const articleId = article.id;
    await tx.articleVersion.createMany({
      data: [{ articleId, hash: data.hash, snapshot: json(data) }],
      skipDuplicates: true,
    });
    if (prev) {
      await tx.newsClusterArticle.deleteMany({
        where: { articleId, primary: false },
      });
      await tx.articleSummary.deleteMany({ where: { articleId } });
      await tx.practiceMcq.deleteMany({ where: { articleId } });
      await tx.mainsQuestion.deleteMany({ where: { articleId } });
      await tx.articleEmbedding.deleteMany({ where: { articleId } });
    }
    return article;
  });
}
export async function cluster(
  a: Article,
  semantic: { id: string; similarity: number }[] = [],
) {
  const date = a.published ?? a.modified ?? a.scraped;
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(172631)`;
    const existing = await tx.newsClusterArticle.findUnique({
      where: { articleId: a.id },
    });
    const candidates = await tx.article.findMany({
      where: {
        id: { not: a.id },
        newsClusterArticle: { primary: true },
        OR: [
          { hash: a.hash },
          { normalized: a.normalized },
          {
            published: {
              gte: new Date(+date - 3 * 86400000),
              lte: new Date(+date + 3 * 86400000),
            },
          },
        ],
      },
      include: { newsClusterArticle: true },
      take: 200,
      orderBy: { published: "desc" },
    });
    const match = candidates.find(
      (b) =>
        b.hash === a.hash ||
        (Math.abs(+date - +(b.published ?? b.modified ?? b.scraped)) <
          3 * 86400000 &&
          sameEvent(
            a.title,
            b.title,
            semantic.find((x) => x.id === b.id)?.similarity,
          )),
    );
    const key = existing?.clusterId ?? a.id;
    if (existing && !existing.primary) return false;
    const clusterId = match?.newsClusterArticle?.clusterId ?? key;
    if (
      clusterId !== key &&
      existing &&
      (await tx.newsClusterArticle.count({ where: { clusterId: key } })) > 1
    )
      return true;
    const c = await tx.newsCluster.upsert({
      where: { id: clusterId },
      create: { id: clusterId, key: clusterId, first: date, last: date },
      update: {},
    });
    await tx.newsCluster.update({
      where: { id: clusterId },
      data: {
        first: c.first < date ? c.first : date,
        last: c.last > date ? c.last : date,
      },
    });
    const data = { clusterId, primary: !match };
    await tx.newsClusterArticle.upsert({
      where: { articleId: a.id },
      create: { ...data, articleId: a.id },
      update: data,
    });
    if (match)
      await tx.article.update({
        where: { id: a.id },
        data: { status: "duplicate" },
      });
    return !match;
  });
}
