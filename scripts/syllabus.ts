import { readFileSync, writeFileSync } from "node:fs";
const lines = readFileSync(process.argv[2], "utf8").split("\n");
const rows: object[] = [];
function section(paper: string, start: number, end: number, labels: string) {
  const text = lines
    .slice(start - 1, end)
    .filter((x) => !/^\s*\d+\s*$/.test(x))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  const subjects = labels.split("|");
  const parts = text.includes("") ? text.split("").slice(1) : [text];
  if (parts.length !== subjects.length) throw Error(paper + " " + parts.length);
  parts.forEach((s, i) => {
    const statement = s.trim(),
      subject = subjects[i];
    rows.push({
      paper,
      examStage:
        paper === "Interview" ? paper : paper === "Prelims" ? paper : "Mains",
      subject,
      topic: statement.split(/[:—,]/)[0].split(" ").slice(0, 8).join(" "),
      subtopic: paper + "-" + (i + 1),
      statement,
      keywords: [
        ...new Set(
          (subject + " " + statement)
            .toLowerCase()
            .match(/[a-z]{5,}/g)
            ?.filter(
              (w) =>
                ![
                  "their",
                  "which",
                  "other",
                  "about",
                  "india",
                  "indian",
                  "issues",
                  "including",
                  "various",
                ].includes(w),
            ),
        ),
      ],
    });
  });
}
section(
  "Prelims",
  71,
  81,
  "Current events|History|Geography|Polity|Economy|Environment|Science",
);
section(
  "GS1",
  166,
  202,
  "Culture|Indian History|Indian History|Indian History|World History|Indian Society|Indian Society|Indian Society|Indian Society|Geography|Geography|Geography",
);
section(
  "GS2",
  206,
  265,
  "Constitution|Polity|Polity|Constitution|Polity|Polity|Polity|Constitution|Polity|Governance|Governance|Social Justice|Social Justice|Social Justice|Governance|Governance|International Relations|International Relations|International Relations|International Relations",
);
section(
  "GS3",
  269,
  323,
  "Economy|Economy|Economy|Agriculture|Agriculture|Agriculture|Agriculture|Economy|Economy|Economy|Science and Technology|Science and Technology|Science and Technology|Environment|Disaster Management|Internal Security|Internal Security|Internal Security|Internal Security|Internal Security",
);
section(
  "GS4",
  332,
  358,
  "Ethics|Ethics|Aptitude|Emotional Intelligence|Ethics|Public Service Values|Integrity|Ethical Case Studies",
);
section("Essay", 159, 161, "Essay");
section("Interview", 36, 45, "Personality");
writeFileSync("data/syllabus/2026.json", JSON.stringify(rows, null, 2));
