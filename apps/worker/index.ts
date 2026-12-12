import { Worker, UnrecoverableError } from "bullmq";
import {
  connection,
  stages,
  queue,
  closeQueues,
  enqueue,
  type Task,
} from "../../packages/shared/jobs.js";
import { env, log } from "../../packages/config/index.js";
import { db } from "../../packages/database/index.js";
import { indexReference } from "../../packages/ai/index.js";
import { processTask } from "./process.js";
import { closeHttp } from "../../packages/scraper/http.js";
const tz = "Asia/Kolkata";
const active = stages.filter(
  (s) => !process.env.STAGES || process.env.STAGES.split(",").includes(s),
);
if (active.includes("discover")) {
  await queue("discover").upsertJobScheduler(
    "sources",
    { pattern: process.env.SCRAPE_CRON ?? "0 */6 * * *", tz },
    { name: "discover", data: {} },
  );
  if (process.env.RUN_ON_START !== "false") await enqueue("discover", {});
}
if (active.includes("compile")) {
  for (const period of ["daily", "weekly", "monthly"] as const) {
    const pattern =
      process.env[period.toUpperCase() + "_CRON"] ??
      { daily: "50 23 * * *", weekly: "52 23 * * 0", monthly: "55 23 * * *" }[
        period
      ];
    await queue("compile").upsertJobScheduler(
      period,
      { pattern, tz },
      { name: "compile", data: { period } },
    );
  }
}
if (active.includes("classify"))
  await indexReference().catch(() =>
    log.error("Syllabus embeddings unavailable, using rule fallback"),
  );
const workers = active.map((stage) => {
  const worker = new Worker<Task>(
    stage,
    async (job) => {
      const run = stage + "-" + job.id;
      const data = { stage, status: "running", attempts: job.attemptsMade + 1 };
      await db.processingJob.upsert({
        where: { run },
        create: { ...data, run },
        update: data,
      });
      try {
        await processTask(stage, job.data, run);
        await db.processingJob.update({
          where: { run },
          data: { status: "completed" },
        });
      } catch (e) {
        const blocked =
          e instanceof Error &&
          /denied|HTTP 40[13]|licence|not approved/.test(e.message);
        const status =
          blocked || data.attempts >= (job.opts.attempts ?? 1)
            ? "failed"
            : "retrying";
        await db.processingJob.update({ where: { run }, data: { status } });
        const sourceId = job.data.sourceId;
        if (sourceId) {
          await db.scrapingLog.create({
            data: {
              sourceId,
              message:
                stage +
                " " +
                status +
                " " +
                (e instanceof Error ? e.name : "error"),
            },
          });
          await db.scrapingJob.updateMany({ where: { run }, data: { status } });
        }
        log.warn(
          { run, status, kind: e instanceof Error ? e.name : "error" },
          "Stage failed",
        );
        if (blocked) throw new UnrecoverableError("Access denied");
        throw Error("Stage failed");
      }
    },
    { connection, concurrency: env.CONCURRENCY },
  );
  worker.on("error", () => log.error({ stage }, "Queue error"));
  return worker;
});
log.info({ active }, "Workers ready");
async function stop() {
  await Promise.all(workers.map((w) => w.close()));
  await closeQueues();
  await closeHttp();
  await db.$disconnect();
}
process.once("SIGTERM", stop);
process.once("SIGINT", stop);
