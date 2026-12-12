import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { db, saveVector, nearest } from "../../packages/database/index.js";
import { store, cluster } from "../../packages/database/articles.js";
import { classify } from "../../packages/syllabus/index.js";
import { Worker } from "bullmq";
import { connection, queue } from "../../packages/shared/jobs.js";
describe.skipIf(process.env.INTEGRATION !== "1")(
  "local PostgreSQL, Redis and API",
  () => {
    let app: NestFastifyApplication;
    const slug = randomUUID();
    const headers = { "x-api-key": process.env.API_KEY! };
    const get = (url: string) => app.inject({ url, headers });
    beforeAll(async () => {
      const { server } = await import("../../apps/api/server.js");
      app = await server();
    }, 30000);
    afterAll(async () => {
      await db.source.deleteMany({ where: { slug } });
      await db.newsCluster.deleteMany({
        where: { newsClusterArticle: { none: {} }, key: { in: created } },
      });
      await app.close();
    });
    const created: string[] = [];
    it("checks authorization, health, validation and OpenAPI", async () => {
      expect((await app.inject({ url: "/health/ready" })).statusCode).toBe(200);
      expect(
        (await app.inject({ url: "/api/v1/current-affairs" })).statusCode,
      ).toBe(401);
      expect((await get("/api/v1/admin/sources")).statusCode).toBe(403);
      expect((await get("/api/v1/current-affairs?limit=999")).statusCode).toBe(
        400,
      );
      expect(
        Object.keys((await get("/openapi.json")).json().paths).length,
      ).toBeGreaterThan(45);
      expect(
        (
          await app.inject({
            method: "POST",
            url: "/api/v1/admin/scraping/run",
            headers: { "x-api-key": process.env.ADMIN_KEY! },
            payload: { url: "http://localhost" },
          })
        ).statusCode,
      ).toBe(400);
    });
    it("serves all public collection routes and protects source settings", async () => {
      for (const name of [
        "current-affairs",
        "current-affairs/today",
        "current-affairs/latest",
        "current-affairs/important",
        "syllabus",
        "syllabus/topics",
        "pyqs",
        "mcqs",
        "mains/questions",
        "compilations/daily",
        "compilations/weekly",
        "compilations/monthly",
      ]) {
        expect((await get("/api/v1/" + name)).statusCode, name).toBe(200);
      }
      const admin = { "x-api-key": process.env.ADMIN_KEY! };
      const sources = (
        await app.inject({ url: "/api/v1/admin/sources", headers: admin })
      ).json().data as { id: string; slug: string }[];
      const blocked = sources.find((s) => s.slug === "drishti")!;
      expect(
        (
          await app.inject({
            url: "/api/v1/admin/sources/" + blocked.id,
            method: "PATCH",
            headers: admin,
            payload: { enabled: true },
          })
        ).statusCode,
      ).toBe(400);
      expect(
        (
          await app.inject({
            url: "/api/v1/search/semantic",
            method: "POST",
            headers,
            payload: { q: "unavailable" },
          })
        ).statusCode,
      ).toBe(503);
    });
    it("upserts, classifies, stores vectors and pages across articles", async () => {
      const s = await db.source.create({
        data: { slug, url: "https://example.org" },
      });
      for (const n of [12341, 12342]) {
        const title =
          "Indian economy agriculture investment development " + slug + " " + n;
        const link = {
          title,
          url: s.url + "/" + slug + "/" + n,
          original: s.url,
        };
        const r = {
          title,
          content:
            "India government policy inflation budget agriculture investment " +
            slug +
            n,
          published: new Date().toISOString(),
          modified: null,
          category: "test",
          author: null,
        };
        const a = await store(s.id, link, r);
        created.push(a.id);
        expect((await store(s.id, link, r)).id).toBe(a.id);
        expect(await cluster(a)).toBe(true);
        const duplicate = await store(
          s.id,
          { ...link, url: link.url + "-copy" },
          r,
        );
        expect(await cluster(duplicate)).toBe(false);
        expect(
          (
            await db.newsClusterArticle.findUniqueOrThrow({
              where: { articleId: duplicate.id },
            })
          ).clusterId,
        ).toBe(a.id);
        expect(await classify(a.id, title + " " + r.content, null)).toBe(true);
        const m = await db.articleEmbedding.create({
          data: { articleId: a.id, model: "fixture" },
        });
        const v = Array.from({ length: 384 }, (_, i) =>
          i === n % 384 ? 1 : 0,
        );
        await saveVector("article", m.id, v);
        expect((await nearest("article", v))[0].id).toBe(m.id);
      }
      const url = "/api/v1/current-affairs?limit=1&source=" + slug;
      const first = (await get(url)).json();
      expect(first.data).toHaveLength(1);
      const id = first.data[0].id;
      for (const suffix of [
        "",
        "/related",
        "/sources",
        "/pyqs",
        "/mcqs",
        "/mains-questions",
      ]) {
        expect(
          (await get("/api/v1/current-affairs/" + id + suffix)).statusCode,
        ).toBe(200);
      }
      expect(
        (await get("/api/v1/current-affairs/" + id + "/sources")).json().data,
      ).toHaveLength(2);
      expect(first.data[0].articleSyllabusMapping.length).toBeGreaterThan(0);
      const next = (
        await get(url + "&cursor=" + first.pagination.nextCursor)
      ).json();
      expect(next.data[0].id).not.toBe(first.data[0].id);
      expect(
        (await get("/api/v1/search?q=agriculture&source=" + slug)).json().data,
      ).toHaveLength(2);
    });
    it("executes a real BullMQ job in a private queue", async () => {
      const name = "test-" + slug;
      const { Queue, QueueEvents } = await import("bullmq");
      const q = new Queue(name, { connection }),
        events = new QueueEvents(name, { connection });
      const worker = new Worker(name, async (job) => job.data.x + 1, {
        connection,
      });
      try {
        await events.waitUntilReady();
        const job = await q.add("increment", { x: 1 });
        expect(await job.waitUntilFinished(events, 4000)).toBe(2);
        expect(await queue("classify").getJobCounts()).toHaveProperty("active");
      } finally {
        await worker.close();
        await events.close();
        await q.obliterate();
        await q.close();
      }
    });
  },
);
