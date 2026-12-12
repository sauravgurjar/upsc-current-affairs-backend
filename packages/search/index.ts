import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db, vector } from "../database/index.js";
import { midnight } from "../shared/index.js";
import { embed } from "../ai/index.js";
import { ServiceUnavailableException } from "@nestjs/common";
const str = z.string().trim().min(1).max(300);
const rating = z.coerce.number().int().min(0).max(100).optional();
export const paging = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.uuid().optional(),
});
export const filters = paging
  .extend({
    startDate: z.iso.date().optional(),
    endDate: z.iso.date().optional(),
    source: str.optional(),
    language: z.enum(["hi", "en"]).optional(),
    examStage: str.optional(),
    paper: str.optional(),
    subject: str.optional(),
    topic: str.optional(),
    subtopic: str.optional(),
    minRelevance: rating,
    maxRelevance: rating,
    importance: str.optional(),
    keyword: str.optional(),
    q: str.optional(),
    question: str.optional(),
    sortBy: z.enum(["published", "relevance", "updatedAt", "rank"]).optional(),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict()
  .refine(
    (f) =>
      (f.minRelevance ?? 0) <= (f.maxRelevance ?? 100) &&
      (!f.startDate || !f.endDate || f.startDate <= f.endDate),
  );
const sql = Prisma.sql;
export const details = {
  source: { select: { slug: true, url: true } },
  articleRelevanceScore: true,
  articleSyllabusMapping: { include: { topic: true } },
  articlePyqMapping: { include: { pyq: true } },
  articleSummary: true,
};
export async function search(
  input: unknown,
  mode: "list" | "keyword" | "semantic" | "hybrid" = "list",
  scope?: { topicId?: string; pyqId?: string },
) {
  const f = filters.parse(input);
  const query = f.q ?? f.keyword ?? f.question;
  if (mode !== "list") str.parse(query);
  const where = [sql`a.status='published'`];
  if (f.source) where.push(sql`s.slug=${f.source}`);
  if (f.language) where.push(sql`a.language=${f.language}`);
  if (f.startDate) where.push(sql`a.published>=${midnight(f.startDate)}`);
  if (f.endDate)
    where.push(sql`a.published<${new Date(+midnight(f.endDate) + 86400000)}`);
  if (f.minRelevance !== undefined) where.push(sql`r.score>=${f.minRelevance}`);
  if (f.maxRelevance !== undefined) where.push(sql`r.score<=${f.maxRelevance}`);
  if (f.importance) where.push(sql`r.importance=${f.importance}`);
  const topics: Prisma.Sql[] = [];
  for (const key of [
    "examStage",
    "paper",
    "subject",
    "topic",
    "subtopic",
  ] as const)
    if (f[key]) topics.push(sql`${Prisma.raw('t."' + key + '"')}=${f[key]}`);
  if (scope?.topicId) topics.push(sql`t.id=${scope.topicId}::uuid`);
  if (topics.length)
    where.push(
      sql`EXISTS(SELECT 1 FROM article_syllabus_mappings m JOIN syllabus_topics t ON t.id=m."topicId" WHERE m."articleId"=a.id AND ${Prisma.join(topics, " AND ")})`,
    );
  if (scope?.pyqId)
    where.push(
      sql`EXISTS(SELECT 1 FROM article_pyq_mappings p WHERE p."articleId"=a.id AND p."pyqId"=${scope.pyqId}::uuid)`,
    );
  let rank = sql`0::float`;
  if (query) {
    const lexical = sql`to_tsvector('simple',a.title||' '||coalesce(a.content,''))`;
    const tsq = sql`websearch_to_tsquery('simple',${query})`;
    const match = sql`${lexical} @@ ${tsq}`;
    rank = sql`ts_rank_cd(${lexical},${tsq},32)`;
    const v =
      mode === "semantic" || mode === "hybrid" ? await embed(query) : null;
    if (!v && mode === "semantic") throw new ServiceUnavailableException();
    if (v) {
      const sim = sql`coalesce(1-(e.vector <=> ${vector(v)}::vector),0)`;
      where.push(
        mode === "semantic"
          ? sql`${sim}>=0.35`
          : sql`(${match} OR ${sim}>=0.45)`,
      );
      rank = mode === "semantic" ? sim : sql`0.6*${sim}+0.4*${rank}`;
    } else where.push(match);
  }
  const sort = {
    rank,
    published: sql`coalesce(a.published,a.modified,a.scraped)`,
    updatedAt: sql`a."updatedAt"`,
    relevance: sql`r.score`,
  }[f.sortBy ?? (query ? "rank" : "published")];
  const direction = f.sortOrder === "asc" ? sql`ASC` : sql`DESC`;
  const cursor = f.cursor
    ? sql`WHERE (k,id) ${f.sortOrder === "asc" ? sql`>` : sql`<`} (SELECT k,id FROM hits WHERE id=${f.cursor}::uuid)`
    : Prisma.empty;
  const hits = await db.$queryRaw<
    { id: string }[]
  >`WITH hits AS (SELECT a.id,${sort} k FROM articles a JOIN sources s ON s.id=a."sourceId" JOIN article_relevance_scores r ON r."articleId"=a.id LEFT JOIN article_embeddings e ON e."articleId"=a.id WHERE ${Prisma.join(where, " AND ")}) SELECT id FROM hits ${cursor} ORDER BY k ${direction},id ${direction} LIMIT ${f.limit + 1} OFFSET ${f.cursor ? 0 : (f.page - 1) * f.limit}`;
  const ids = hits.slice(0, f.limit).map((h) => h.id);
  const rows = await db.article.findMany({
    where: { id: { in: ids }, status: "published" },
    include: details,
  });
  return {
    items: ids.flatMap((id) => rows.filter((r) => r.id === id)),
    pagination: {
      limit: f.limit,
      page: f.page,
      nextCursor: hits.length > f.limit ? ids.at(-1) : null,
    },
  };
}
