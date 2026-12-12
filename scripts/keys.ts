import { randomBytes } from "node:crypto";
import { writeFileSync, existsSync } from "node:fs";
const key = () => randomBytes(32).toString("hex");
const dest = process.argv[2] ?? ".env";
if (!existsSync(dest)) {
  const keys = "API_KEY=" + key() + "\nADMIN_KEY=" + key() + "\n";
  const password = key();
  const extra =
    dest === ".env"
      ? "DATABASE_URL=postgresql://upsc:" +
        password +
        "@localhost:5432/upsc?connection_limit=8\nREDIS_URL=redis://localhost:6379\nPOSTGRES_PASSWORD=" +
        password +
        "\n"
      : "";
  writeFileSync(dest, keys + extra, { mode: 0o600, flag: "wx" });
}
