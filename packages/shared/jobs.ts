import { Queue } from "bullmq";
import { env } from "../config/index.js";
import { hash } from "./index.js";
import type { Link, Extract } from "../scraper/index.js";
export const stages = [
  "discover",
  "scrape",
  "pdf",
  "normalize",
  "duplicate",
  "embed",
  "classify",
  "summary",
  "mcq",
  "mains",
  "compile",
  "recovery",
] as const;
export type Stage = (typeof stages)[number];
export type Task = {
  sourceId?: string;
  articleId?: string;
  link?: Link;
  record?: Extract;
  startDate?: string;
  endDate?: string;
  period?: "daily" | "weekly" | "monthly";
  revision?: string;
  queue?: Stage;
  failed?: string;
};
const url = new URL(env.REDIS_URL);
export const connection = {
  host: url.hostname,
  port: Number(url.port || 6379),
  password: decodeURIComponent(url.password) || undefined,
  username: url.username || undefined,
  db: Number(url.pathname.slice(1) || 0),
  ...(url.protocol === "rediss:" ? { tls: {} } : {}),
};
const queues = new Map<Stage, Queue<Task>>();
export function queue(stage: Stage) {
  let q = queues.get(stage);
  if (!q) {
    q = new Queue<Task>(stage, {
      connection,
      defaultJobOptions: {
        attempts: 4,
        backoff: { type: "exponential", delay: 5000 },
        removeOnComplete: 500,
        removeOnFail: 1000,
      },
    });
    queues.set(stage, q);
  }
  return q;
}
export async function enqueue(stage: Stage, data: Task, priority = 5) {
  const job = await queue(stage).add(stage, data, {
    jobId: hash(stage + JSON.stringify(data) + Math.floor(Date.now() / 60000)),
    priority,
  });
  return { jobId: job.id, stage };
}
export async function closeQueues() {
  await Promise.all([...queues.values()].map((q) => q.close()));
}
