import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { ConnectionNotFoundError } from "../errors/index.js";
import type { ParsedConnections } from "../providers/connection-config.js";
import { createProvider } from "../providers/connection-config.js";
import type { IDbProvider } from "../providers/db.js";
import { describeTableHandler } from "../tools/describe-table/handler.js";
import { InputSchema as DescribeTableSchema } from "../tools/describe-table/schema.js";
import { explainQueryHandler } from "../tools/explain-query/handler.js";
import { InputSchema as ExplainQuerySchema } from "../tools/explain-query/schema.js";
import { listConnectionsHandler } from "../tools/list-connections/handler.js";
import { InputSchema as ListConnectionsSchema } from "../tools/list-connections/schema.js";
import { listTablesHandler } from "../tools/list-tables/handler.js";
import { InputSchema as ListTablesSchema } from "../tools/list-tables/schema.js";
import { runQueryHandler } from "../tools/run-query/handler.js";
import { InputSchema as RunQuerySchema } from "../tools/run-query/schema.js";

function resolveProvider(
  connectionName: string | undefined,
  connections: ParsedConnections,
): IDbProvider {
  if (connectionName !== undefined) {
    const config = connections.named.get(connectionName);
    if (!config) throw new ConnectionNotFoundError(connectionName);
    return createProvider(config);
  }
  if (connections.default === null) {
    throw new ConnectionNotFoundError("default");
  }
  return createProvider(connections.default);
}

export function registerTools(server: McpServer, connections: ParsedConnections): void {
  server.tool(
    "list_connections",
    "List all configured database connections and their dialects. Call this first to see what databases are available.",
    ListConnectionsSchema.shape,
    () => ({
      content: [{ type: "text", text: listConnectionsHandler(connections) }],
    }),
  );

  server.tool(
    "list_tables",
    "List all tables and views in a database with row counts and sizes.",
    ListTablesSchema.shape,
    async (input) => {
      const provider = resolveProvider(input.connection, connections);
      try {
        return { content: [{ type: "text", text: await listTablesHandler(input, provider) }] };
      } finally {
        await provider.close();
      }
    },
  );

  server.tool(
    "describe_table",
    "Show columns (types, nullability, defaults, primary keys), indexes, and foreign keys for a table or view.",
    DescribeTableSchema.shape,
    async (input) => {
      const provider = resolveProvider(input.connection, connections);
      try {
        return { content: [{ type: "text", text: await describeTableHandler(input, provider) }] };
      } finally {
        await provider.close();
      }
    },
  );

  server.tool(
    "run_query",
    "Execute a read-only SELECT query and return results as a formatted table. Only SELECT and WITH statements are permitted.",
    RunQuerySchema.shape,
    async (input) => {
      const provider = resolveProvider(input.connection, connections);
      try {
        return { content: [{ type: "text", text: await runQueryHandler(input, provider) }] };
      } finally {
        await provider.close();
      }
    },
  );

  server.tool(
    "explain_query",
    "Run EXPLAIN ANALYZE (Postgres) or EXPLAIN (MySQL/SQLite) on a SELECT query to show the execution plan. Useful for diagnosing slow queries.",
    ExplainQuerySchema.shape,
    async (input) => {
      const provider = resolveProvider(input.connection, connections);
      try {
        return { content: [{ type: "text", text: await explainQueryHandler(input, provider) }] };
      } finally {
        await provider.close();
      }
    },
  );
}
