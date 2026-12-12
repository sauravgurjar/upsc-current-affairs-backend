import {
  Controller,
  Module,
  Get,
  Post,
  Patch,
  Body,
  Param,
  ParseUUIDPipe,
  HttpCode,
  BadRequestException,
} from "@nestjs/common";
import { z } from "zod";
import { db } from "../../packages/database/index.js";
import { adapter } from "../../packages/scraper/index.js";
import { stages, queue, enqueue } from "../../packages/shared/jobs.js";
import { required } from "./content.js";
const run = z.strictObject({ sourceId: z.uuid().optional() });
const backfill = run
  .extend({
    sourceId: z.uuid(),
    startDate: z.iso.date(),
    endDate: z.iso.date(),
  })
  .refine((v) => v.startDate <= v.endDate);
@Controller("admin")
class Admin {
  @Get("sources") sources() {
    return db.source.findMany({
      include: { sourceConfiguration: true, scraperCheckpoint: true },
    });
  }
  @Get("sources/:id/status") async status(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return required(
      await db.source.findUnique({
        where: { id },
        include: {
          scraperCheckpoint: true,
          scrapingJob: { take: 1, orderBy: { createdAt: "desc" } },
          scrapingLog: { take: 5, orderBy: { createdAt: "desc" } },
        },
      }),
    );
  }
  @Patch("sources/:id") async patch(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() b: unknown,
  ) {
    const { enabled, intervalMs } = z
      .strictObject({
        enabled: z.boolean(),
        intervalMs: z.number().int().min(2500).max(60000).optional(),
      })
      .parse(b);
    const src = await this.status(id);
    if (enabled) {
      try {
        adapter(src.slug);
      } catch {
        throw new BadRequestException();
      }
    }
    return db.source.update({
      where: { id },
      data: {
        enabled,
        ...(intervalMs
          ? { sourceConfiguration: { update: { settings: { intervalMs } } } }
          : {}),
      },
    });
  }
  @Post("scraping/run") @HttpCode(202) async start(@Body() b: unknown) {
    const t = run.parse(b ?? {});
    if (t.sourceId && !(await this.status(t.sourceId)).enabled)
      throw new BadRequestException();
    return enqueue("discover", t, 1);
  }
  @Post("scraping/backfill") @HttpCode(202) async history(@Body() b: unknown) {
    const t = backfill.parse(b);
    if (!(await this.status(t.sourceId)).enabled)
      throw new BadRequestException();
    return enqueue("discover", t, 10);
  }
  @Post("scraping/retry") @HttpCode(202) async retry(@Body() b: unknown) {
    const { id } = z.strictObject({ id: z.uuid() }).parse(b);
    const job = await this.job(id);
    if (job.status !== "failed") throw new BadRequestException();
    return enqueue(
      "recovery",
      {
        queue: z.enum(stages).parse(job.stage),
        failed: job.run.slice(job.stage.length + 1),
      },
      1,
    );
  }
  @Get("jobs") jobs() {
    return db.processingJob.findMany({
      take: 100,
      orderBy: { updatedAt: "desc" },
    });
  }
  @Get("jobs/:id") async job(@Param("id", ParseUUIDPipe) id: string) {
    return required(await db.processingJob.findUnique({ where: { id } }));
  }
  @Get("scraping/logs") logs() {
    return db.scrapingLog.findMany({
      take: 100,
      orderBy: { createdAt: "desc" },
    });
  }
  @Get("statistics") async stats() {
    return {
      articles: await db.article.groupBy({ by: ["status"], _count: true }),
      queues: Object.fromEntries(
        await Promise.all(
          stages.map(async (stage) => [
            stage,
            await queue(stage).getJobCounts(),
          ]),
        ),
      ),
    };
  }
}
@Module({ controllers: [Admin] })
export class AdminModule {}
