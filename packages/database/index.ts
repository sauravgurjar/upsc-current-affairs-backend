import "dotenv/config";
import { PrismaClient, Prisma } from "@prisma/client";
export const db = new PrismaClient();
export const json = (v: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(v));
export function vector(v: number[]) {
  if (v.length !== 384 || !v.every(Number.isFinite))
    throw Error("Invalid embedding");
  return JSON.stringify(v);
}
const tables = {
  article: Prisma.sql`article_embeddings`,
  topic: Prisma.sql`syllabus_topics`,
  pyq: Prisma.sql`previous_year_questions`,
};
export async function saveVector(
  table: keyof typeof tables,
  id: string,
  v: number[],
) {
  await db.$executeRaw`UPDATE ${tables[table]} SET vector=${vector(v)}::vector WHERE id=${id}::uuid`;
}
export function nearest(table: keyof typeof tables, v: number[], limit = 5) {
  return db.$queryRaw<
    { id: string; similarity: number }[]
  >`SELECT id,1-(vector <=> ${vector(v)}::vector) similarity FROM ${tables[table]} WHERE vector IS NOT NULL ORDER BY vector <=> ${vector(v)}::vector LIMIT ${limit}`;
}
