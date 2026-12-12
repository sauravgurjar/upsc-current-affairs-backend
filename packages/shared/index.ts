import { createHash } from "node:crypto";
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export const clean = (s: string) =>
  s
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u200b-\u200f\ufeff\s]+/gu, " ")
    .trim();
export const normalize = (s: string) =>
  clean(s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " "));
export function similarity(a: string, b: string) {
  const x = new Set(normalize(a).split(" ")),
    y = new Set(normalize(b).split(" "));
  return (2 * [...x].filter((w) => y.has(w)).length) / (x.size + y.size);
}
export function sameEvent(a: string, b: string, cosine = 0) {
  const numbers = (s: string) => s.match(/\p{N}+/gu)?.join(",") ?? "";
  const fuzzy = similarity(a, b);
  return (
    numbers(a) === numbers(b) &&
    (fuzzy >= 0.87 || (cosine >= 0.95 && fuzzy > 0.45))
  );
}
export const dateIST = (d = new Date()) =>
  new Date(+d + 19800000).toISOString().slice(0, 10);
export const midnight = (day: string) => new Date(day + "T00:00:00+05:30");
