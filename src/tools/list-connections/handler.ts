import type { ParsedConnections } from "../../providers/connection-config.js";

export function listConnectionsHandler(connections: ParsedConnections): string {
  if (connections.named.size === 0) {
    return [
      "No database connections configured.",
      "",
      "Set environment variables to add connections:",
      "  DEVDB_URL=postgres://localhost/mydb          (default connection)",
      "  DEVDB_STAGING=mysql://staging-host/mydb      (named: staging)",
      "  DEVDB_LOCAL=sqlite:///path/to/local.db       (named: local)",
    ].join("\n");
  }

  const rows = [...connections.named.values()].map((c) => {
    const isDefault = connections.default?.name === c.name;
    const tag = isDefault ? "  (default)" : "";
    const safeUrl = maskCredentials(c.url);
    return `  ${c.name.padEnd(16)}  ${c.dialect.padEnd(8)}  ${safeUrl}${tag}`;
  });

  return [`Configured connections (${connections.named.size}):`, "", ...rows].join("\n");
}

function maskCredentials(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.password) parsed.password = "****";
    return parsed.toString();
  } catch {
    return url;
  }
}
