import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { parseConnectionsFromEnv } from "./providers/connection-config.js";
import { registerTools } from "./registry/tool-registry.js";

export function createServer(): McpServer {
  const connections = parseConnectionsFromEnv();

  const server = new McpServer({
    name: "sqlens-mcp",
    version: "0.1.0",
  });

  registerTools(server, connections);

  return server;
}
