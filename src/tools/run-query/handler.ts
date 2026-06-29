import type { IDbProvider } from "../../providers/db.js";
import type { QueryResult } from "../../providers/db.js";
import type { Input } from "./schema.js";

export async function runQueryHandler(input: Input, provider: IDbProvider): Promise<string> {
  const result = await provider.runQuery(input.sql, input.params);
  return formatResult(result, input.max_rows);
}

function formatResult(result: QueryResult, maxRows: number): string {
  const truncated = result.rowCount > maxRows;
  const rows = truncated ? result.rows.slice(0, maxRows) : result.rows;

  const header = `${result.rowCount} row${result.rowCount !== 1 ? "s" : ""}  ·  ${result.durationMs}ms`;

  if (result.columns.length === 0 || rows.length === 0) {
    return `${header}\n\n(no rows returned)`;
  }

  const colWidths = result.columns.map((col) =>
    Math.max(col.length, ...rows.map((r) => String(r[col] ?? "NULL").length)),
  );

  const headerRow = result.columns.map((col, i) => col.padEnd(colWidths[i] ?? 0)).join("  ");
  const separator = colWidths.map((w) => "─".repeat(w)).join("  ");
  const dataRows = rows.map((row) =>
    result.columns.map((col, i) => String(row[col] ?? "NULL").padEnd(colWidths[i] ?? 0)).join("  "),
  );

  const lines = [header, "", headerRow, separator, ...dataRows];

  if (truncated) {
    lines.push(`\n(showing ${maxRows} of ${result.rowCount} rows)`);
  }

  return lines.join("\n");
}
