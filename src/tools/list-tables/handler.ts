import type { IDbProvider } from "../../providers/db.js";
import type { TableSummary } from "../../providers/db.js";
import type { Input } from "./schema.js";

export async function listTablesHandler(input: Input, provider: IDbProvider): Promise<string> {
  const tables = await provider.listTables();

  if (tables.length === 0) {
    return "No tables or views found in this database.";
  }

  const views = tables.filter((t) => t.type === "view");
  const regularTables = tables.filter((t) => t.type === "table");

  const lines: string[] = [
    `Database: ${provider.dialect}${input.connection ? ` (${input.connection})` : ""}`,
    `${regularTables.length} table${regularTables.length !== 1 ? "s" : ""}, ${views.length} view${views.length !== 1 ? "s" : ""}`,
    "",
  ];

  if (regularTables.length > 0) {
    lines.push("Tables:");
    lines.push(formatTableList(regularTables));
  }

  if (views.length > 0) {
    if (regularTables.length > 0) lines.push("");
    lines.push("Views:");
    lines.push(formatTableList(views));
  }

  return lines.join("\n");
}

function formatTableList(tables: TableSummary[]): string {
  const nameWidth = Math.max(...tables.map((t) => t.name.length));

  return tables
    .map((t) => {
      const rows =
        t.rowCount !== null ? `${t.rowCount.toLocaleString()} rows` : "row count unavailable";
      const size = t.sizeBytes !== null ? `  ${formatBytes(t.sizeBytes)}` : "";
      return `  ${t.name.padEnd(nameWidth)}  ${rows}${size}`;
    })
    .join("\n");
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
