import { env } from "../config/index.js";
import { db, nearest } from "../database/index.js";
import { assessment, infer } from "../ai/index.js";
import { normalize } from "../shared/index.js";
const hindi: Record<string, string[]> = {
  Polity: ["संसद", "लोकसभा", "विधानसभा"],
  Economy: ["अर्थव्यवस्था", "मुद्रा", "बजट", "वित्त"],
  Environment: ["जलवायु", "पर्यावरण", "प्रदूषण"],
  Agriculture: ["किसान", "कृषि"],
  Governance: ["मंत्रालय", "योजना", "नीति"],
  Constitution: ["संविधान"],
  Science: ["विज्ञान", "अंतरिक्ष"],
  Geography: ["भूगोल"],
  "International Relations": ["विदेश", "द्विपक्षीय"],
};
export function score(signals: number[], blocked = false) {
  const score = blocked
    ? 0
    : Math.round(signals.reduce((sum, v, i) => sum + v * env.WEIGHTS[i], 0));
  return {
    score,
    importance:
      score >= 85
        ? "Critical"
        : score >= 70
          ? "Highly Important"
          : score >= 50
            ? "Important"
            : score >= 30
              ? "Low Priority"
              : "Irrelevant",
  };
}
export async function classify(
  articleId: string,
  text: string,
  v: number[] | null,
) {
  const words = new Set(normalize(text).split(" "));
  const sem = new Map(
    (v ? await nearest("topic", v, 12) : []).map((x) => [x.id, x.similarity]),
  );
  const matches = (await db.syllabusTopic.findMany())
    .map((t) => {
      const hits = [...t.keywords, ...(hindi[t.subject] ?? [])].filter((k) =>
        words.has(k),
      ).length;
      return {
        topicId: t.id,
        similarity: Math.min(
          1,
          Math.max(0, sem.get(t.id) ?? 0) + Math.min(0.85, 0.28 * hits),
        ),
      };
    })
    .filter((t) => t.similarity >= 0.4)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, 5);
  const pyqs = (v ? await nearest("pyq", v, 3) : []).filter(
    (q) => q.similarity >= 0.58,
  );
  const ai = await infer(
    assessment,
    "Assess UPSC relevance. Irrelevant includes routine crime, celebrity news, ads and partisan rhetoric without policy.",
    text,
    articleId,
  );
  const policy =
    /policy|scheme|legislation|parliament|cabinet|bill\b|योजना|विधेयक|नीति|सरकार/i.test(
      text,
    );
  const blocked =
    ai?.irrelevant ||
    (!policy &&
      /bollywood|celebrity|gossip|murder|arrested|sponsored|buy now|हत्या|गिरफ्तार|विज्ञापन|party rally/i.test(
        text,
      ));
  const signals = [
    matches[0]?.similarity ?? 0,
    pyqs[0]?.similarity ?? 0,
    ai?.significance ??
      Number(/india|global|national|भारत|राष्ट्रीय/i.test(text)),
    ai?.policy ?? Number(policy),
    ai?.prelims ?? Number(/\d/.test(text)),
    ai?.mains ?? Number(policy || text.length > 800),
  ];
  const result = score(signals, blocked || !matches.length);
  const data = {
    ...result,
    prelims: Math.round(signals[4] * 100),
    mains: Math.round(signals[5] * 100),
    confidence: ai?.confidence ?? 0.4,
    reason: blocked
      ? "Exclusion rule"
      : !matches.length
        ? "No syllabus match"
        : (ai?.reason ?? "Lexical and available semantic signals"),
    model: ai ? env.MODEL : "rules-v1",
    breakdown: { signals, weights: env.WEIGHTS },
  };
  await db.$transaction([
    db.articleSyllabusMapping.deleteMany({ where: { articleId } }),
    db.articlePyqMapping.deleteMany({ where: { articleId } }),
    db.articleSyllabusMapping.createMany({
      data: matches.map((m) => ({ articleId, ...m })),
    }),
    db.articlePyqMapping.createMany({
      data: pyqs.map((m) => ({
        articleId,
        pyqId: m.id,
        similarity: m.similarity,
      })),
    }),
    db.articleRelevanceScore.upsert({
      where: { articleId },
      create: { articleId, ...data },
      update: data,
    }),
    db.article.update({
      where: { id: articleId },
      data: { status: data.score >= 30 ? "published" : "rejected" },
    }),
  ]);
  return data.score >= 30;
}
