import {
  Controller,
  Module,
  Get,
  Post,
  Query,
  Param,
  Body,
  ParseUUIDPipe,
  NotFoundException,
  HttpCode,
} from "@nestjs/common";
import { z } from "zod";
import { db } from "../../packages/database/index.js";
import { details, search, paging } from "../../packages/search/index.js";
import { dateIST } from "../../packages/shared/index.js";
import { enqueue } from "../../packages/shared/jobs.js";
import { infer } from "../../packages/ai/index.js";
export function required<T>(v: T | null) {
  if (v === null) throw new NotFoundException();
  return v;
}
type Params = Record<string, string>;
export async function article(id: string) {
  return required(
    await db.article.findFirst({
      where: { id, status: "published" },
      include: { ...details, newsClusterArticle: true },
    }),
  );
}
async function cluster(id: string) {
  const primary = await article(id);
  const clusterId = primary.newsClusterArticle?.clusterId;
  if (!clusterId) throw new NotFoundException();
  const group = await db.newsCluster.findUniqueOrThrow({
    where: { id: clusterId },
    include: {
      newsClusterArticle: {
        include: {
          article: {
            select: {
              id: true,
              title: true,
              description: true,
              canonical: true,
              source: { select: { slug: true } },
            },
          },
        },
      },
    },
  });
  return {
    ...group,
    primary: id,
    combinedSummary: [
      ...new Set(
        group.newsClusterArticle
          .map((r) => r.article.description)
          .filter(Boolean),
      ),
    ],
    summary: primary.articleSummary,
    syllabus: primary.articleSyllabusMapping,
    score: primary.articleRelevanceScore?.score,
  };
}
@Controller("current-affairs")
class Affairs {
  @Get() list(@Query() q: Params) {
    return search(q);
  }
  @Get("today") today(@Query() q: Params) {
    return search({ ...q, startDate: dateIST(), endDate: dateIST() });
  }
  @Get("latest") latest(@Query() q: Params) {
    return search({ ...q, sortBy: "published", sortOrder: "desc" });
  }
  @Get("important") important(@Query() q: Params) {
    return search({
      ...q,
      minRelevance: Math.max(70, Number(q.minRelevance ?? 70)),
    });
  }
  @Get(":id") one(@Param("id", ParseUUIDPipe) id: string) {
    return article(id);
  }
  @Get(":id/summary") async summary(@Param("id", ParseUUIDPipe) id: string) {
    return required((await article(id)).articleSummary);
  }
  @Get(":id/related") related(@Param("id", ParseUUIDPipe) id: string) {
    return cluster(id);
  }
  @Get(":id/sources") async sources(@Param("id", ParseUUIDPipe) id: string) {
    return (await cluster(id)).newsClusterArticle.map((x) => x.article);
  }
  @Get(":id/pyqs") async pyqs(@Param("id", ParseUUIDPipe) id: string) {
    return (await article(id)).articlePyqMapping;
  }
  @Get(":id/mcqs") async mcqs(@Param("id", ParseUUIDPipe) articleId: string) {
    await article(articleId);
    return db.practiceMcq.findMany({
      where: { articleId },
      select: mcqSelection,
    });
  }
  @Get(":id/mains-questions") async mains(
    @Param("id", ParseUUIDPipe) articleId: string,
  ) {
    await article(articleId);
    return db.mainsQuestion.findMany({ where: { articleId } });
  }
}
function page(input: unknown) {
  const { limit, page, cursor } = paging.parse(input);
  return {
    take: limit,
    orderBy: { id: "asc" as const },
    ...(cursor
      ? { cursor: { id: cursor }, skip: 1 }
      : { skip: (page - 1) * limit }),
  };
}
@Controller()
class Reference {
  @Get("syllabus") versions() {
    return cached("upsc:syllabus:2026", () =>
      db.syllabusVersion.findMany({ include: { syllabusTopic: true } }),
    );
  }
  @Get("syllabus/topics") topics(@Query() q: Params) {
    return db.syllabusTopic.findMany({
      where: { paper: q.paper, subject: q.subject, examStage: q.examStage },
      ...page(q),
    });
  }
  @Get("syllabus/topics/:id") async topic(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return required(await db.syllabusTopic.findUnique({ where: { id } }));
  }
  @Get("syllabus/topics/:id/current-affairs") mapped(
    @Param("id", ParseUUIDPipe) topicId: string,
    @Query() q: Params,
  ) {
    return search(q, "list", { topicId });
  }
  @Get("syllabus/papers/:paper/current-affairs") paper(
    @Param("paper") paper: string,
    @Query() q: Params,
  ) {
    return search({ ...q, paper });
  }
  @Get("pyqs") questions(@Query() q: Params) {
    return db.previousYearQuestion.findMany({
      where: {
        paper: q.paper,
        subject: q.subject,
        examStage: q.examStage,
        year: z.coerce.number().int().optional().parse(q.year),
      },
      ...page(q),
    });
  }
  @Get("pyqs/:id") async question(@Param("id", ParseUUIDPipe) id: string) {
    return required(
      await db.previousYearQuestion.findUnique({
        where: { id },
        include: { topic: true },
      }),
    );
  }
  @Get("pyqs/:id/related-current-affairs") linked(
    @Param("id", ParseUUIDPipe) pyqId: string,
    @Query() q: Params,
  ) {
    return search(q, "list", { pyqId });
  }
}
const mcqSelection = {
  id: true,
  articleId: true,
  payload: true,
  article: { select: { canonical: true } },
};
const byArticle = z.strictObject({ articleId: z.uuid() });
async function generate(body: unknown, kind: "mains" | "mcq" | "summary") {
  const { articleId } = byArticle.parse(body);
  await article(articleId);
  return enqueue(kind, { articleId }, 1);
}
@Controller()
class Practice {
  @Get("mcqs") list(@Query() q: Params) {
    return db.practiceMcq.findMany({
      ...page(q),
      where: { article: { status: "published" } },
      select: mcqSelection,
    });
  }
  @Post("mcqs/generate") @HttpCode(202) generate(@Body() body: unknown) {
    return generate(body, "mcq");
  }
  @Post("mcqs/evaluate") @HttpCode(200) async evaluate(@Body() body: unknown) {
    const { id, answer } = z
      .strictObject({ id: z.uuid(), answer: z.number().int().min(0).max(3) })
      .parse(body);
    const row = required(await db.practiceMcq.findUnique({ where: { id } }));
    return {
      correct: row.answer === answer,
      answer: row.answer,
      articleId: row.articleId,
    };
  }
  @Get("mains/questions") mains(@Query() q: Params) {
    return db.mainsQuestion.findMany({
      ...page(q),
      where: { article: { status: "published" } },
    });
  }
  @Post("mains/questions/generate") @HttpCode(202) mainsGen(
    @Body() body: unknown,
  ) {
    return generate(body, "mains");
  }
  @Get("compilations/daily") daily(@Query() q: Params) {
    return db.dailyCompilation.findMany({
      ...page(q),
      orderBy: { start: "desc" },
    });
  }
  @Get("compilations/weekly") weekly(@Query() q: Params) {
    return db.weeklyCompilation.findMany({
      ...page(q),
      orderBy: { start: "desc" },
    });
  }
  @Get("compilations/monthly") monthly(@Query() q: Params) {
    return db.monthlyCompilation.findMany({
      ...page(q),
      orderBy: { start: "desc" },
    });
  }
  @Get("compilations/:id") async compilation(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    const args = { where: { id } };
    return required(
      (await db.dailyCompilation.findUnique(args)) ??
        (await db.weeklyCompilation.findUnique(args)) ??
        (await db.monthlyCompilation.findUnique(args)),
    );
  }
  @Post("compilations/generate") @HttpCode(202) compile(@Body() b: unknown) {
    return enqueue(
      "compile",
      z
        .strictObject({
          period: z.enum(["daily", "weekly", "monthly"]),
          endDate: z.iso.date().optional(),
        })
        .parse(b),
    );
  }
}
@Controller()
class Intelligence {
  @Get("search") keyword(@Query() q: Params) {
    return search(q, "keyword");
  }
  @Post("search/semantic") @HttpCode(200) semantic(@Body() b: unknown) {
    return search(b, "semantic");
  }
  @Post("search/hybrid") @HttpCode(200) hybrid(@Body() b: unknown) {
    return search(b, "hybrid");
  }
  @Post("ai/summarize") @HttpCode(202) summarize(@Body() b: unknown) {
    return generate(b, "summary");
  }
  @Post("ai/generate-notes") @HttpCode(202) notes(@Body() b: unknown) {
    return generate(b, "summary");
  }
  @Post("ai/generate-test") @HttpCode(202) async test(@Body() b: Params) {
    const result = await search(b, b.q || b.keyword ? "hybrid" : "list");
    return Promise.all(
      result.items.map((a) => enqueue("mcq", { articleId: a.id })),
    );
  }
  @Post("ai/ask") @HttpCode(200) async ask(@Body() b: Params) {
    const question = z.string().min(1).max(300).parse(b.question);
    const { items } = await search({ ...b, limit: 5 }, "hybrid");
    const insufficient = {
      status: "insufficient_information",
      answer: null,
      sources: [],
    };
    if (!items.length) return insufficient;
    const refs = items.map((a) => ({
      articleId: a.id,
      url: a.canonical,
      text: a.title + " " + a.content?.slice(0, 950),
      pyqs: a.articlePyqMapping.map((m) => m.pyq.text),
    }));
    const result = await infer(
      z.object({
        answer: z.string().nullable(),
        evidence: z.string().min(15),
        articleId: z.uuid(),
      }),
      "Answer the question in its language using only these records. Return null if unsupported. Cite a verbatim supporting quote and its articleId.",
      JSON.stringify({ question, refs }),
    );
    const source = refs.find(
      (r) =>
        r.articleId === result?.articleId && r.text.includes(result.evidence),
    );
    return result?.answer && source
      ? {
          ...result,
          sources: [{ articleId: source.articleId, url: source.url }],
        }
      : insufficient;
  }
}
@Module({ controllers: [Affairs, Reference, Practice, Intelligence] })
export class ContentModule {}
import { cached } from "./cache.js";
