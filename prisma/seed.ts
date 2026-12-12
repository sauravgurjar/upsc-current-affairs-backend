import { db } from "../packages/database/index.js";
import { readFileSync } from "node:fs";
const sites: string[] = JSON.parse(readFileSync("data/sites.json", "utf8"));
const slugs =
  "drishti vision insights express pib prs rbi isro mea niti moef sansad finance mospi budget".split(
    " ",
  );
for (const [i, host] of sites.entries()) {
  const slug = slugs[i],
    url = "https://" + host;
  await db.source.upsert({
    where: { slug },
    create: {
      slug,
      url,
      enabled: slug === "isro",
      sourceConfiguration: {
        create: { settings: { intervalMs: slug === "prs" ? 10000 : 2500 } },
      },
    },
    update: { url },
  });
}
const version = "CSE-2026",
  url =
    "https://upsc.gov.in/uploads/2026/05/Civil-Services-Preliminary-Examination-2026-Notice-E.pdf";
const { id: versionId } = await db.syllabusVersion.upsert({
  where: { version },
  create: { version, url },
  update: { url },
});
for (const row of JSON.parse(readFileSync("data/syllabus/2026.json", "utf8"))) {
  const { paper, subtopic } = row;
  await db.syllabusTopic.upsert({
    where: { versionId_paper_subtopic: { versionId, paper, subtopic } },
    create: { versionId, ...row },
    update: row,
  });
}
const questions: [string, string][] = JSON.parse(
  readFileSync("data/pyqs/2026.json", "utf8"),
);
for (const [i, [subtopic, text]] of questions.entries()) {
  const topic = await db.syllabusTopic.findFirstOrThrow({
    where: { versionId, subtopic },
  });
  const key = { year: 2026, examStage: "Mains", paper: "GS2", number: i + 1 };
  const data = {
    ...key,
    text,
    marks: 10,
    subject: topic.subject,
    topicId: topic.id,
    options: [],
    url: "https://www.upsc.gov.in/uploads/2026/09/QP-CSM-26-010926-GENERAL-STUDIES-PAPER-II-1.pdf#page=2",
  };
  await db.previousYearQuestion.upsert({
    where: { year_examStage_paper_number: key },
    create: data,
    update: data,
  });
}
await db.$disconnect();
