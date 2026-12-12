import { db, saveVector } from "../packages/database/index.js";
import { indexReference, embed, articleText } from "../packages/ai/index.js";
import { env } from "../packages/config/index.js";
if (env.LIGHT === "true") throw Error("Set LIGHT=false to create embeddings");
await indexReference();
let cursor: string | undefined;
for (;;) {
  const batch: { id: string; title: string; content: string | null }[] =
    await db.article.findMany({
      where: { status: { in: ["published", "rejected"] } },
      take: 100,
      orderBy: { id: "asc" },
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
  if (!batch.length) break;
  for (const a of batch) {
    const v = await embed(articleText(a.title, a.content));
    if (!v) throw Error("Embedding unavailable");
    const data = { articleId: a.id, model: env.EMBED_MODEL };
    const row = await db.articleEmbedding.upsert({
      where: { articleId: a.id },
      create: data,
      update: data,
    });
    await saveVector("article", row.id, v);
  }
  cursor = batch.at(-1)?.id;
}
await db.$disconnect();
