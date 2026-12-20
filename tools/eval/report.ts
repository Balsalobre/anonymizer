import type { Score, TypeScore } from "./score.ts";

const percent = (value: number | null): string =>
  value === null ? "-" : `${(value * 100).toFixed(1)}%`;

const row = (cells: readonly string[], widths: readonly number[]): string =>
  cells
    .map((cell, i) => (i === 0 ? cell.padEnd(widths[i] ?? 0) : cell.padStart(widths[i] ?? 0)))
    .join("  ");

/**
 * The table of a score. Values of the documents are shown only with `details`, and only for what
 * went wrong: a corpus may be real text, so by default nothing of it is printed.
 */
export function renderReport(score: Score, details: boolean): string {
  const header = [
    "type",
    "gold",
    "found",
    "partial",
    "wrongtype",
    "missed",
    "recall",
    "hidden",
    "precision",
    "unexpected",
  ];
  const rows: (TypeScore | (Omit<TypeScore, "type"> & { type: string }))[] = [
    ...score.byType,
    { type: "TOTAL", ...score.total },
  ];
  const cells = rows.map((r) => [
    r.type,
    String(r.gold),
    String(r.found),
    String(r.partial),
    String(r.wrongType),
    String(r.missed),
    percent(r.recall),
    percent(r.hiddenRate),
    percent(r.precision),
    String(r.unexpected),
  ]);
  const widths = header.map((h, i) => Math.max(h.length, ...cells.map((c) => c[i]?.length ?? 0)));
  const lines = [row(header, widths), ...cells.map((c) => row(c, widths))];
  lines.push(
    "",
    "recall: gold found with its type. hidden: gold fully covered, any type (what matters for privacy).",
    "precision: predictions that overlap something a person marked. unexpected: those that do not.",
  );
  if (details) {
    const bad = score.results.filter(({ outcome }) => outcome !== "found");
    lines.push("", `Gold not found (${bad.length}):`);
    for (const r of bad) {
      lines.push(
        `  ${r.outcome.padEnd(10)} ${r.gold.type} ${r.document}@${r.gold.start}: ${JSON.stringify(r.text)}`,
      );
    }
    lines.push("", `Unexpected (${score.unexpected.length}):`);
    for (const u of score.unexpected) {
      lines.push(`  ${u.source.padEnd(4)} ${u.type} ${u.document}: ${JSON.stringify(u.text)}`);
    }
  }
  return lines.join("\n");
}
