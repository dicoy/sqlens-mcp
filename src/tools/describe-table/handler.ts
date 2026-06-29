import type { IDbProvider, TableDetail } from "../../providers/db.js";
import type { Input } from "./schema.js";

export async function describeTableHandler(input: Input, provider: IDbProvider): Promise<string> {
  const detail = await provider.describeTable(input.table);
  return formatDetail(detail);
}

function formatColumns(detail: TableDetail): string[] {
  const nameWidth = Math.max(...detail.columns.map((c) => c.name.length));
  const typeWidth = Math.max(...detail.columns.map((c) => c.type.length));
  return detail.columns.map((col) => {
    const pk = col.primaryKey ? " PK" : "   ";
    const nullable = col.nullable ? "NULL    " : "NOT NULL";
    const def = col.defaultValue !== null ? `  default: ${col.defaultValue}` : "";
    return `  ${col.name.padEnd(nameWidth)}  ${col.type.padEnd(typeWidth)}  ${nullable}${pk}${def}`;
  });
}

function formatIndexes(detail: TableDetail): string[] {
  if (detail.indexes.length === 0) return [];
  return [
    "",
    "Indexes:",
    ...detail.indexes.map((idx) => {
      const unique = idx.unique ? "UNIQUE  " : "        ";
      return `  ${unique}  ${idx.name}  (${idx.columns.join(", ")})`;
    }),
  ];
}

function formatForeignKeys(detail: TableDetail): string[] {
  if (detail.foreignKeys.length === 0) return [];
  return [
    "",
    "Foreign keys:",
    ...detail.foreignKeys.map(
      (fk) => `  ${fk.column}  →  ${fk.referencedTable}.${fk.referencedColumn}`,
    ),
  ];
}

function formatDetail(detail: TableDetail): string {
  const header = [`${detail.type === "view" ? "View" : "Table"}: ${detail.name}`, "", "Columns:"];
  return [
    ...header,
    ...formatColumns(detail),
    ...formatIndexes(detail),
    ...formatForeignKeys(detail),
  ].join("\n");
}
