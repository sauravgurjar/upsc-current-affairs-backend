import "dotenv/config";
import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    env: {
      LIGHT: "true",
      DATABASE_URL: process.env.DATABASE_URL ?? "postgresql://localhost/test",
      REDIS_URL: process.env.REDIS_URL ?? "redis://localhost:6379",
    },
  },
});
