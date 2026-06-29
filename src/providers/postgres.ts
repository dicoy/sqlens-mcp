import pg from "pg";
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

const { Pool } = pg;

function assertSelectOnly(sql: string): void {
  const normalized = sql.trim().toLowerCase();
  if (!normalized.startsWith("select") && !normalized.startsWith("with")) {
    throw new ReadOnlyViolationError();
  }
}

export class PostgresProvider implements IDbProvider {
  readonly dialect = "postgres" as const;
  private pool: pg.Pool;

  constructor(connectionString: string, name: string) {
    try {
      this.pool = new Pool({ connectionString, max: 3 });
    } catch (err) {
      throw new ConnectionFailedError(name, err instanceof Error ? err.message : String(err));
    }
  }

  async listTables(): Promise<TableSummary[]> {
    const result = await this.pool.query<{
      name: string;
      type: string;
      row_count: string | null;
      size_bytes: string | null;
    }>(`
      SELECT
        t.table_name AS name,
        CASE t.table_type WHEN 'VIEW' THEN 'view' ELSE 'table' END AS type,
        CASE t.table_type
          WHEN 'VIEW' THEN NULL
          ELSE (SELECT n_live_tup FROM pg_stat_user_tables WHERE relname = t.table_name)
        END AS row_count,
        CASE t.table_type
          WHEN 'VIEW' THEN NULL
          ELSE pg_total_relation_size(quote_ident(t.table_name))
        END AS size_bytes
      FROM information_schema.tables t
      WHERE t.table_schema = 'public'
      ORDER BY t.table_type DESC, t.table_name
    `);

    return result.rows.map((r) => ({
      name: r.name,
      type: r.type === "view" ? "view" : "table",
      rowCount: r.row_count !== null ? Number(r.row_count) : null,
      sizeBytes: r.size_bytes !== null ? Number(r.size_bytes) : null,
    }));
  }

  async describeTable(table: string): Promise<TableDetail> {
    const colResult = await this.pool.query<{
      name: string;
      type: string;
      nullable: string;
      default_value: string | null;
      is_pk: boolean;
    }>(
      `
      SELECT
        c.column_name AS name,
        c.udt_name AS type,
        c.is_nullable AS nullable,
        c.column_default AS default_value,
        EXISTS (
          SELECT 1 FROM information_schema.key_column_usage kcu
          JOIN information_schema.table_constraints tc
            ON tc.constraint_name = kcu.constraint_name
            AND tc.table_name = kcu.table_name
          WHERE tc.constraint_type = 'PRIMARY KEY'
            AND kcu.table_name = c.table_name
            AND kcu.column_name = c.column_name
        ) AS is_pk
      FROM information_schema.columns c
      WHERE c.table_schema = 'public' AND c.table_name = $1
      ORDER BY c.ordinal_position
    `,
      [table],
    );

    if (colResult.rows.length === 0) throw new TableNotFoundError(table);

    const columns: ColumnInfo[] = colResult.rows.map((r) => ({
      name: r.name,
      type: r.type,
      nullable: r.nullable === "YES",
      defaultValue: r.default_value,
      primaryKey: r.is_pk,
    }));

    const idxResult = await this.pool.query<{ name: string; columns: string[]; unique: boolean }>(
      `
      SELECT
        i.relname AS name,
        array_agg(a.attname ORDER BY array_position(ix.indkey, a.attnum)) AS columns,
        ix.indisunique AS unique
      FROM pg_index ix
      JOIN pg_class t ON t.oid = ix.indrelid
      JOIN pg_class i ON i.oid = ix.indexrelid
      JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(ix.indkey)
      WHERE t.relname = $1 AND t.relkind = 'r'
      GROUP BY i.relname, ix.indisunique
      ORDER BY i.relname
    `,
      [table],
    );

    const indexes: IndexInfo[] = idxResult.rows.map((r) => ({
      name: r.name,
      columns: r.columns,
      unique: r.unique,
    }));

    const fkResult = await this.pool.query<{
      column: string;
      ref_table: string;
      ref_column: string;
    }>(
      `
      SELECT
        kcu.column_name AS column,
        ccu.table_name AS ref_table,
        ccu.column_name AS ref_column
      FROM information_schema.table_constraints tc
      JOIN information_schema.key_column_usage kcu
        ON tc.constraint_name = kcu.constraint_name
      JOIN information_schema.constraint_column_usage ccu
        ON ccu.constraint_name = tc.constraint_name
      WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_name = $1
    `,
      [table],
    );

    const foreignKeys: ForeignKeyInfo[] = fkResult.rows.map((r) => ({
      column: r.column,
      referencedTable: r.ref_table,
      referencedColumn: r.ref_column,
    }));

    const typeResult = await this.pool.query<{ table_type: string }>(
      `SELECT table_type FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name = $1`,
      [table],
    );
    const tableType = typeResult.rows[0]?.table_type === "VIEW" ? "view" : "table";

    return { name: table, type: tableType, columns, indexes, foreignKeys };
  }

  async runQuery(sql: string, params: unknown[] = []): Promise<QueryResult> {
    assertSelectOnly(sql);
    const start = Date.now();
    try {
      const result = await this.pool.query(sql, params);
      return {
        columns: result.fields.map((f) => f.name),
        rows: result.rows as Record<string, unknown>[],
        rowCount: result.rowCount ?? result.rows.length,
        durationMs: Date.now() - start,
      };
    } catch (err) {
      throw new QueryError(err instanceof Error ? err.message : String(err));
    }
  }

  async explainQuery(sql: string, params: unknown[] = []): Promise<string> {
    assertSelectOnly(sql);
    try {
      const result = await this.pool.query(`EXPLAIN ANALYZE ${sql}`, params);
      return (result.rows as Record<string, string>[]).map((r) => r["QUERY PLAN"]).join("\n");
    } catch (err) {
      throw new QueryError(err instanceof Error ? err.message : String(err));
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}
