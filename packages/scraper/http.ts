import { Agent, request } from "undici";
import { lookup } from "node:dns";
import ip from "ipaddr.js";
import robotsParser from "robots-parser";
import { setTimeout as delay } from "node:timers/promises";
import { Redis } from "ioredis";
import { env } from "../config/index.js";
const agent = "UPSCStudyBot";
export function target(raw: string) {
  const u = new URL(raw);
  if (
    u.protocol !== "https:" ||
    u.username ||
    u.password ||
    u.port ||
    u.hash ||
    !["www.pib.gov.in", "prsindia.org", "www.isro.gov.in"].includes(u.hostname)
  )
    throw Error("Blocked origin");
  return u;
}
const dispatcher = new Agent({
  connections: 1,
  maxResponseSize: 8000000,
  connect: {
    lookup(host, opts, cb) {
      lookup(host, { all: true }, (err, addresses) => {
        if (err) return cb(err, "", 4);
        if (
          !addresses.length ||
          addresses.some((a) => ip.process(a.address).range() !== "unicast")
        )
          return cb(new Error("Blocked address"), "", 4);
        if (opts.all) cb(null, addresses);
        else cb(null, addresses[0].address, addresses[0].family);
      });
    },
  },
});
let redis: Redis | undefined;
export async function closeHttp() {
  await redis?.quit();
  await dispatcher.close();
}
async function read(u: URL, ms: number) {
  redis ??= new Redis(env.REDIS_URL);
  while (!(await redis.set("crawl:" + u.host, "1", "PX", ms, "NX")))
    await delay(500);
  const { body, statusCode } = await request(u, {
    dispatcher,
    headers: { "user-agent": agent },
    signal: AbortSignal.timeout(20000),
  });
  if (statusCode === 404 && u.pathname === "/robots.txt") {
    await body.dump();
    return Buffer.from("User-agent: *");
  }
  if (statusCode !== 200) {
    await body.dump();
    throw Error("Source HTTP " + statusCode);
  }
  return Buffer.from(await body.arrayBuffer());
}
const rules = new Map<
  string,
  { until: number; robots: ReturnType<typeof robotsParser> }
>();
export async function fetchPage(raw: string, interval: number) {
  const u = target(raw),
    r = new URL("/robots.txt", u);
  let item = rules.get(u.host);
  if (!item || item.until < Date.now()) {
    const txt = (await read(r, interval)).toString();
    if (/<html/i.test(txt)) throw Error("Unexpected robots response");
    item = { until: Date.now() + 3600000, robots: robotsParser(r.href, txt) };
    rules.set(u.host, item);
  }
  if (item.robots.isAllowed(raw, agent) !== true) throw Error("Robots denied");
  return read(
    u,
    Math.max(interval, (item.robots.getCrawlDelay(agent) ?? 0) * 1000),
  );
}
