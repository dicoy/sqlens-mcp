import { UnsupportedDialectError } from "../errors/index.js";
import type { Dialect, IDbProvider } from "./db.js";
import { MySqlProvider } from "./mysql.js";
import { PostgresProvider } from "./postgres.js";
import { SqliteProvider } from "./sqlite.js";

export interface ConnectionConfig {
  name: string;
  dialect: Dialect;
  url: string;
}

export interface ParsedConnections {
  default: ConnectionConfig | null;
  named: Map<string, ConnectionConfig>;
}

function detectDialect(url: string): Dialect {
  if (url.startsWith("postgres://") || url.startsWith("postgresql://")) return "postgres";
  if (url.startsWith("mysql://")) return "mysql";
  if (url.startsWith("sqlite://") || url.endsWith(".db") || url.endsWith(".sqlite"))
    return "sqlite";
  throw new UnsupportedDialectError(url.split("://")[0] ?? url);
}

function sqliteFilePath(url: string): string {
  if (url.startsWith("sqlite://")) return url.slice("sqlite://".length);
  return url;
}

export function parseConnectionsFromEnv(): ParsedConnections {
  const named = new Map<string, ConnectionConfig>();
  let defaultConn: ConnectionConfig | null = null;

  const single = process.env.DEVDB_URL;
  if (single) {
    const dialect = detectDialect(single);
    defaultConn = { name: "default", dialect, url: single };
    named.set("default", defaultConn);
  }

  for (const [key, value] of Object.entries(process.env)) {
    if (!key.startsWith("DEVDB_") || key === "DEVDB_URL" || value === undefined) continue;
    const connName = key.slice("DEVDB_".length).toLowerCase().replace(/_/g, "-");
    const dialect = detectDialect(value);
    const config: ConnectionConfig = { name: connName, dialect, url: value };
    named.set(connName, config);
    if (defaultConn === null) defaultConn = config;
  }

  return { default: defaultConn, named };
}

export function createProvider(config: ConnectionConfig): IDbProvider {
  switch (config.dialect) {
    case "postgres":
      return new PostgresProvider(config.url, config.name);
    case "mysql":
      return new MySqlProvider(config.url, config.name);
    case "sqlite":
      return new SqliteProvider(sqliteFilePath(config.url), config.name);
    default: {
      const _exhaustive: never = config.dialect;
      throw new UnsupportedDialectError(_exhaustive);
    }
  }
}
