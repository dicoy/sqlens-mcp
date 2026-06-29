export type Dialect = "postgres" | "mysql" | "sqlite";

export interface ColumnInfo {
  name: string;
  type: string;
  nullable: boolean;
  defaultValue: string | null;
  primaryKey: boolean;
}

export interface IndexInfo {
  name: string;
  columns: string[];
  unique: boolean;
}

export interface ForeignKeyInfo {
  column: string;
  referencedTable: string;
  referencedColumn: string;
}

export interface TableSummary {
  name: string;
  type: "table" | "view";
  rowCount: number | null;
  sizeBytes: number | null;
}

export interface TableDetail {
  name: string;
  type: "table" | "view";
  columns: ColumnInfo[];
  indexes: IndexInfo[];
  foreignKeys: ForeignKeyInfo[];
}

export interface QueryResult {
  columns: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
  durationMs: number;
}

export interface IDbProvider {
  readonly dialect: Dialect;
  listTables(): Promise<TableSummary[]>;
  describeTable(table: string): Promise<TableDetail>;
  runQuery(sql: string, params?: unknown[]): Promise<QueryResult>;
  explainQuery(sql: string, params?: unknown[]): Promise<string>;
  close(): Promise<void>;
}
