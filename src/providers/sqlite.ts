import Database from "better-sqlite3";
import {
  ConnectionFailedError,
  QueryError,
  ReadOnlyViolationError,
  TableNotFoundError,
} from "../errors/index.js";
import type {
  ColumnInfo,
  ForeignKeyInfo,
  IDbProvider,
  IndexInfo,
  QueryResult,
  TableDetail,
  TableSummary,
} from "./db.js";

function assertSelectOnly(sql: string): void {
  const normalized = sql.trim().toLowerCase();
  if (!normalized.startsWith("select") && !normalized.startsWith("with")) {
    throw new ReadOnlyViolationError();
  }
}

interface SqliteMasterRow {
  name: string;
  type: string;
}

interface SqliteColumnRow {
  cid: number;
  name: string;
  type: string;
  notnull: number;
  dflt_value: string | null;
  pk: number;
}

interface SqliteIndexRow {
  name: string;
  unique: number;
}

interface SqliteIndexInfoRow {
  seqno: number;
  cid: number;
  name: string;
}

interface SqliteForeignKeyRow {
  id: number;
  table: string;
  from: string;
  to: string;
}

export class SqliteProvider implements IDbProvider {
  readonly dialect = "sqlite" as const;
  private db: Database.Database;

  constructor(filePath: string, name: string) {
    try {
      this.db = new Database(filePath, { readonly: true });
    } catch (err) {
      throw new ConnectionFailedError(name, err instanceof Error ? err.message : String(err));
    }
  }

  async listTables(): Promise<TableSummary[]> {
    const rows = this.db
      .prepare(
        `SELECT name, type FROM sqlite_master
         WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%'
         ORDER BY type DESC, name`,
      )
      .all() as SqliteMasterRow[];

    return rows.map((r) => {
      let rowCount: number | null = null;
      if (r.type === "table") {
        try {
          const count = this.db.prepare(`SELECT COUNT(*) AS c FROM "${r.name}"`).get() as {
            c: number;
          };
          rowCount = count.c;
        } catch {
          // table may be unreadable
        }
      }
      return {
        name: r.name,
        type: r.type === "view" ? "view" : "table",
        rowCount,
        sizeBytes: null,
      };
    });
  }

  async describeTable(table: string): Promise<TableDetail> {
    const exists = this.db
      .prepare(`SELECT name FROM sqlite_master WHERE name = ? AND type IN ('table','view')`)
      .get(table);
    if (!exists) throw new TableNotFoundError(table);

    const typeRow = this.db
      .prepare("SELECT type FROM sqlite_master WHERE name = ?")
      .get(table) as SqliteMasterRow;
    const tableType = typeRow.type === "view" ? "view" : "table";

    const colRows = this.db.prepare(`PRAGMA table_info("${table}")`).all() as SqliteColumnRow[];
    const columns: ColumnInfo[] = colRows.map((r) => ({
      name: r.name,
      type: r.type || "TEXT",
      nullable: r.notnull === 0 && r.pk === 0,
      defaultValue: r.dflt_value,
      primaryKey: r.pk > 0,
    }));

    const idxRows = this.db.prepare(`PRAGMA index_list("${table}")`).all() as SqliteIndexRow[];
    const indexes: IndexInfo[] = idxRows.map((idx) => {
      const infoRows = this.db
        .prepare(`PRAGMA index_info("${idx.name}")`)
        .all() as SqliteIndexInfoRow[];
      return {
        name: idx.name,
        columns: infoRows.map((r) => r.name),
        unique: idx.unique === 1,
      };
    });

    const fkRows = this.db
      .prepare(`PRAGMA foreign_key_list("${table}")`)
      .all() as SqliteForeignKeyRow[];
    const foreignKeys: ForeignKeyInfo[] = fkRows.map((r) => ({
      column: r.from,
      referencedTable: r.table,
      referencedColumn: r.to,
    }));

    return { name: table, type: tableType, columns, indexes, foreignKeys };
  }

  async runQuery(sql: string, params: unknown[] = []): Promise<QueryResult> {
    assertSelectOnly(sql);
    const start = Date.now();
    try {
      const stmt = this.db.prepare(sql);
      const rows = stmt.all(...params) as Record<string, unknown>[];
      const columns = rows.length > 0 ? Object.keys(rows[0] ?? {}) : [];
      return { columns, rows, rowCount: rows.length, durationMs: Date.now() - start };
    } catch (err) {
      throw new QueryError(err instanceof Error ? err.message : String(err));
    }
  }

  async explainQuery(sql: string, params: unknown[] = []): Promise<string> {
    assertSelectOnly(sql);
    try {
      const rows = this.db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...params) as Record<
        string,
        unknown
      >[];
      return rows.map((r) => Object.values(r).join("  ")).join("\n");
    } catch (err) {
      throw new QueryError(err instanceof Error ? err.message : String(err));
    }
  }

  async close(): Promise<void> {
    this.db.close();
  }
}
