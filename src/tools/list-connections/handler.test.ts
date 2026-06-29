import { describe, expect, it } from "vitest";
import type { ParsedConnections } from "../../providers/connection-config.js";
import { listConnectionsHandler } from "./handler.js";

function makeConnections(
  entries: { name: string; dialect: string; url: string }[],
): ParsedConnections {
  const named = new Map(
    entries.map((e) => [e.name, { name: e.name, dialect: e.dialect as "postgres", url: e.url }]),
  );
  return { default: named.values().next().value ?? null, named };
}

describe("listConnectionsHandler", () => {
  it("shows a setup hint when no connections are configured", () => {
    const result = listConnectionsHandler({ default: null, named: new Map() });
    expect(result).toContain("No database connections");
    expect(result).toContain("DEVDB_URL");
  });

  it("lists all configured connections", () => {
    const result = listConnectionsHandler(
      makeConnections([{ name: "default", dialect: "postgres", url: "postgres://localhost/mydb" }]),
    );
    expect(result).toContain("default");
    expect(result).toContain("postgres");
  });

  it("masks passwords in connection URLs", () => {
    const result = listConnectionsHandler(
      makeConnections([
        { name: "prod", dialect: "postgres", url: "postgres://admin:supersecret@host/db" },
      ]),
    );
    expect(result).not.toContain("supersecret");
    expect(result).toContain("****");
  });

  it("marks the default connection", () => {
    const result = listConnectionsHandler(
      makeConnections([{ name: "dev", dialect: "sqlite", url: "sqlite:///dev.db" }]),
    );
    expect(result).toContain("(default)");
  });
});
