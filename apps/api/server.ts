import "reflect-metadata";
import { timingSafeEqual } from "node:crypto";
import {
  Controller,
  Get,
  Module,
  ServiceUnavailableException,
  HttpException,
  Header,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from "@nestjs/platform-fastify";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import type { FastifyReply, FastifyRequest } from "fastify";
import helmet from "@fastify/helmet";
import cors from "@fastify/cors";
import rate from "@fastify/rate-limit";
import { cache } from "./cache.js";
import { z } from "zod";
import { map } from "rxjs";
import { db } from "../../packages/database/index.js";
import { env, log } from "../../packages/config/index.js";
import { ContentModule } from "./content.js";
import { AdminModule } from "./admin.js";
import { closeQueues } from "../../packages/shared/jobs.js";
let requests = 0;
@Controller()
class Health {
  @Get(["health", "health/live"]) live() {
    return { status: "ok" };
  }
  @Get("health/ready") async ready() {
    try {
      await db.$queryRaw`SELECT 1 FROM sources LIMIT 1`;
      await cache.ping();
      return this.live();
    } catch {
      throw new ServiceUnavailableException();
    }
  }
  @Get("metrics") @Header("content-type", "text/plain") async metrics() {
    return (
      "upsc_requests_total " +
      requests +
      "\nupsc_articles " +
      (await db.article.count()) +
      "\nupsc_failed_jobs " +
      (await db.processingJob.count({ where: { status: "failed" } })) +
      "\n"
    );
  }
  async onApplicationShutdown() {
    await closeQueues();
    await cache.quit();
    await db.$disconnect();
  }
}
@Module({ controllers: [Health], imports: [ContentModule, AdminModule] })
class App {}
function equal(a: string, b: string) {
  const x = Buffer.from(a),
    y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
const failure = (id: string, status: number) => ({
  success: false,
  data: null,
  metadata: { requestId: id },
  pagination: null,
  errors: [
    {
      status,
      message:
        (
          {
            400: "Invalid request",
            401: "Unauthorized",
            403: "Forbidden",
            404: "Not found",
            429: "Rate limited",
            503: "Service unavailable",
          } as Record<number, string>
        )[status] ?? "Request failed",
    },
  ],
});
export async function server() {
  const keys = z
    .object({ API_KEY: z.string().min(24), ADMIN_KEY: z.string().min(24) })
    .refine((v) => v.API_KEY !== v.ADMIN_KEY)
    .parse({ API_KEY: process.env.API_KEY, ADMIN_KEY: process.env.ADMIN_KEY });
  const adapter = new FastifyAdapter({
    bodyLimit: 32768,
    requestTimeout: 15000,
    connectionTimeout: 110000,
    requestIdHeader: false,
  });
  const app = await NestFactory.create<NestFastifyApplication>(App, adapter, {
    logger: false,
  });
  app.setGlobalPrefix("api/v1", {
    exclude: ["health", "health/live", "health/ready", "metrics"],
  });
  const fast = adapter.getInstance();
  await fast.register(helmet);
  await fast.register(cors, { origin: env.ALLOWED_ORIGIN ?? false });
  await fast.register(rate, { max: 120, timeWindow: 60000 });
  fast.addHook("onRequest", async (req, res) => {
    requests++;
    res.header("x-request-id", req.id);
    const route = req.routeOptions.url ?? "";
    if (["/health", "/health/live", "/health/ready"].includes(route)) return;
    const key = String(req.headers["x-api-key"] ?? "");
    if (equal(key, keys.ADMIN_KEY)) return;
    const status = !equal(key, keys.API_KEY)
      ? 401
      : route.startsWith("/api/v1/admin/") || route === "/metrics"
        ? 403
        : 0;
    if (status) return res.code(status).send(failure(req.id, status));
  });
  fast.addHook("onResponse", async (req, res) => {
    log.info(
      { id: req.id, route: req.routeOptions.url, status: res.statusCode },
      "Request",
    );
  });
  app.useGlobalFilters({
    catch(error, host) {
      const ctx = host.switchToHttp(),
        req = ctx.getRequest<FastifyRequest>(),
        res = ctx.getResponse<FastifyReply>();
      const status =
        error instanceof z.ZodError
          ? 400
          : error instanceof HttpException
            ? error.getStatus()
            : error?.statusCode === 429
              ? 429
              : 500;
      if (status === 500)
        log.error({ id: req.id, kind: error?.name }, "Request failed");
      res.code(status).send(failure(req.id, status));
    },
  });
  app.useGlobalInterceptors({
    intercept(ctx, next) {
      const req = ctx.switchToHttp().getRequest<FastifyRequest>();
      return next
        .handle()
        .pipe(
          map((value) =>
            req.url.split("?")[0] === "/metrics"
              ? value
              : {
                  success: true,
                  data: value?.items ?? value,
                  metadata: { requestId: req.id },
                  pagination: value?.pagination ?? null,
                  errors: [],
                },
          ),
        );
    },
  });
  const config = new DocumentBuilder()
    .setTitle("UPSC Intelligence")
    .setVersion("1")
    .addApiKey({ type: "apiKey", in: "header", name: "x-api-key" }, "key")
    .addSecurityRequirements("key")
    .build();
  const doc = documentInputs(SwaggerModule.createDocument(app, config));
  fast.get("/openapi.json", async () => doc);
  app.enableShutdownHooks();
  await app.init();
  return app;
}
import { documentInputs } from "./openapi.js";
