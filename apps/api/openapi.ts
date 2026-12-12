import type { OpenAPIObject } from "@nestjs/swagger";
import { z } from "zod";
import { filters } from "../../packages/search/index.js";
export function documentInputs(doc: OpenAPIObject) {
  const input = z.toJSONSchema(filters, { io: "input", target: "openapi-3.0" });
  const str = { type: "string" as const },
    uuid = { ...str, format: "uuid" },
    date = { ...str, format: "date" };
  const body = (
    properties: Record<string, object>,
    required = Object.keys(properties),
  ) => ({
    type: "object" as const,
    additionalProperties: false,
    properties,
    required,
  });
  for (const [path, item] of Object.entries(doc.paths)) {
    if (path.startsWith("/health") && item.get) item.get.security = [];
    if (
      item.get &&
      (/\/current-affairs(\/(today|latest|important))?$/.test(path) ||
        path.endsWith("/search"))
    ) {
      item.get.parameters ??= [];
      for (const [name, schema] of Object.entries(input.properties ?? {})) {
        item.get.parameters.push({
          name,
          in: "query",
          schema: schema as typeof str,
        });
      }
    }
    const op = item.post ?? item.patch;
    if (!op) continue;
    let schema: object = body({ articleId: uuid });
    if (
      path.includes("/search/") ||
      path.endsWith("/ask") ||
      path.endsWith("/generate-test")
    )
      schema = input;
    if (path.endsWith("/evaluate"))
      schema = body({
        id: uuid,
        answer: { type: "integer", minimum: 0, maximum: 3 },
      });
    if (path.endsWith("/compilations/generate"))
      schema = body(
        {
          period: { ...str, enum: ["daily", "weekly", "monthly"] },
          endDate: date,
        },
        ["period"],
      );
    if (path.endsWith("/run")) schema = body({ sourceId: uuid }, []);
    if (path.endsWith("/backfill"))
      schema = body({ sourceId: uuid, startDate: date, endDate: date });
    if (path.endsWith("/retry")) schema = body({ id: uuid });
    if (item.patch)
      schema = body(
        {
          enabled: { type: "boolean" },
          intervalMs: { type: "integer", minimum: 2500 },
        },
        ["enabled"],
      );
    op.requestBody = {
      required: !path.endsWith("/run"),
      content: { "application/json": { schema } },
    };
  }
  return doc;
}
