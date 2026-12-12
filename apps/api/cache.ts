import { Redis } from "ioredis";
import { env, log } from "../../packages/config/index.js";
export const cache = new Redis(env.REDIS_URL, {
  maxRetriesPerRequest: 1,
  connectTimeout: 3000,
});
cache.on("error", () => log.warn("Cache unavailable"));
export async function cached<T>(key: string, load: () => Promise<T>) {
  const v = await cache.get(key).catch(() => null);
  if (v) return JSON.parse(v) as T;
  const data = await load();
  await cache.set(key, JSON.stringify(data), "EX", 300).catch(() => null);
  return data;
}
