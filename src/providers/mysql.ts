import mysql from "mysql2/promise";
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

export class MySqlProvider implements IDbProvider {
  readonly dialect = "mysql" as const;
  private pool: mysql.Pool;
  private database: string;

  constructor(connectionString: string, name: string) {
    try {
      this.pool = mysql.createPool(connectionString);
      const url = new URL(connectionString);
      this.database = url.pathname.replace(/^\//, "");
    } catch (err) {
      throw new ConnectionFailedError(name, err instanceof Error ? err.message : String(err));
    }
  }

  async listTables(): Promise<TableSummary[]> {
    const [rows] = await this.pool.query<mysql.RowDataPacket[]>(
      `SELECT
        table_name AS name,
        CASE table_type WHEN 'VIEW' THEN 'view' ELSE 'table' END AS type,
        CASE table_type WHEN 'VIEW' THEN NULL ELSE table_rows END AS row_count,
        CASE table_type WHEN 'VIEW' THEN NULL ELSE data_length + index_length END AS size_bytes
       FROM information_schema.tables
       WHERE table_schema = ?
       ORDER BY table_type DESC, table_name`,
      [this.database],
    );

    return rows.map((r) => ({
      name: String(r.name),
      type: r.type === "view" ? "view" : "table",
      rowCount: r.row_count !== null ? Number(r.row_count) : null,
      sizeBytes: r.size_bytes !== null ? Number(r.size_bytes) : null,
    }));
  }

  async describeTable(table: string): Promise<TableDetail> {
    const [colRows] = await this.pool.query<mysql.RowDataPacket[]>(
      `SELECT column_name, column_type, is_nullable, column_default, column_key
       FROM information_schema.columns
       WHERE table_schema = ? AND table_name = ?
       ORDER BY ordinal_position`,
      [this.database, table],
    );

    if (colRows.length === 0) throw new TableNotFoundError(table);

    const columns: ColumnInfo[] = colRows.map((r) => ({
      name: String(r.column_name),
      type: String(r.column_type),
      nullable: r.is_nullable === "YES",
      defaultValue: r.column_default !== null ? String(r.column_default) : null,
      primaryKey: r.column_key === "PRI",
    }));

    const [idxRows] = await this.pool.query<mysql.RowDataPacket[]>(
      `SELECT index_name, GROUP_CONCAT(column_name ORDER BY seq_in_index) AS columns,
              MIN(non_unique) = 0 AS \`unique\`
       FROM information_schema.statistics
       WHERE table_schema = ? AND table_name = ?
       GROUP BY index_name`,
      [this.database, table],
    );

    const indexes: IndexInfo[] = idxRows.map((r) => ({
      name: String(r.index_name),
      columns: String(r.columns).split(","),
      unique: Boolean(r.unique),
    }));

    const [fkRows] = await this.pool.query<mysql.RowDataPacket[]>(
      `SELECT kcu.column_name AS \`column\`, kcu.referenced_table_name AS ref_table,
              kcu.referenced_column_name AS ref_column
       FROM information_schema.key_column_usage kcu
       JOIN information_schema.table_constraints tc
         ON tc.constraint_name = kcu.constraint_name AND tc.table_name = kcu.table_name
       WHERE tc.constraint_type = 'FOREIGN KEY'
         AND kcu.table_schema = ? AND kcu.table_name = ?`,
      [this.database, table],
    );

    const foreignKeys: ForeignKeyInfo[] = fkRows
      .filter((r) => r.ref_table !== null)
      .map((r) => ({
        column: String(r.column),
        referencedTable: String(r.ref_table),
        referencedColumn: String(r.ref_column),
      }));

    const [typeRows] = await this.pool.query<mysql.RowDataPacket[]>(
      `SELECT table_type FROM information_schema.tables
       WHERE table_schema = ? AND table_name = ?`,
      [this.database, table],
    );
    const tableType = typeRows[0]?.table_type === "VIEW" ? "view" : "table";

    return { name: table, type: tableType, columns, indexes, foreignKeys };
  }

  async runQuery(sql: string, params: unknown[] = []): Promise<QueryResult> {
    assertSelectOnly(sql);
    const start = Date.now();
    try {
      const [rows, fields] = await this.pool.query<mysql.RowDataPacket[]>(sql, params);
      const columns = (fields as mysql.FieldPacket[]).map((f) => f.name);
      return {
        columns,
        rows: rows as Record<string, unknown>[],
        rowCount: rows.length,
        durationMs: Date.now() - start,
      };
    } catch (err) {
      throw new QueryError(err instanceof Error ? err.message : String(err));
    }
  }

  async explainQuery(sql: string, params: unknown[] = []): Promise<string> {
    assertSelectOnly(sql);
    try {
      const [rows] = await this.pool.query<mysql.RowDataPacket[]>(`EXPLAIN ${sql}`, params);
      if (rows.length === 0) return "(no plan returned)";
      const keys = Object.keys(rows[0] ?? {});
      const header = keys.join("\t");
      const dataRows = rows.map((r) => keys.map((k) => String(r[k] ?? "NULL")).join("\t"));
      return [header, ...dataRows].join("\n");
    } catch (err) {
      throw new QueryError(err instanceof Error ? err.message : String(err));
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}
