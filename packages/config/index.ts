import "dotenv/config";
import { z } from "zod";
import { pino } from "pino";
export const env = z
  .object({
    DATABASE_URL: z.url(),
    REDIS_URL: z.url(),
    OLLAMA_URL: z.url().default("http://localhost:11434"),
    MODEL: z.string().default("qwen2.5:3b"),
    EMBED_MODEL: z
      .string()
      .default("Xenova/paraphrase-multilingual-MiniLM-L12-v2"),
    PORT: z.coerce.number().int().positive().default(3000),
    CONCURRENCY: z.coerce.number().int().min(1).max(16).default(2),
    WEIGHTS: z
      .string()
      .default("35,20,15,10,10,10")
      .transform((s) => s.split(",").map(Number))
      .pipe(
        z
          .array(z.number().nonnegative())
          .length(6)
          .refine((a) => a.reduce((x, y) => x + y) === 100),
      ),
    LIGHT: z.enum(["true", "false"]).default("false"),
    ALLOWED_ORIGIN: z.url().optional(),
  })
  .parse(process.env);
export const log = pino();
