import { describe, expect, it, vi } from "vitest";
import type { IDbProvider } from "../../providers/db.js";
import { listTablesHandler } from "./handler.js";

const makeProvider = (overrides: Partial<IDbProvider> = {}): IDbProvider => ({
  dialect: "postgres",
  listTables: vi.fn().mockResolvedValue([]),
  describeTable: vi.fn(),
  runQuery: vi.fn(),
  explainQuery: vi.fn(),
  close: vi.fn().mockResolvedValue(undefined),
  ...overrides,
});

describe("listTablesHandler", () => {
  it("returns a message when the database has no tables", async () => {
    const result = await listTablesHandler({}, makeProvider());
    expect(result).toContain("No tables");
  });

  it("shows table names with row counts", async () => {
    const result = await listTablesHandler(
      {},
      makeProvider({
        listTables: vi.fn().mockResolvedValue([
          { name: "users", type: "table", rowCount: 1234, sizeBytes: 65536 },
          { name: "orders", type: "table", rowCount: 5678, sizeBytes: null },
        ]),
      }),
    );
    expect(result).toContain("users");
    expect(result).toContain("1,234");
    expect(result).toContain("orders");
  });

  it("separates tables and views into sections", async () => {
    const result = await listTablesHandler(
      {},
      makeProvider({
        listTables: vi.fn().mockResolvedValue([
          { name: "users", type: "table", rowCount: 10, sizeBytes: null },
          { name: "active_users", type: "view", rowCount: null, sizeBytes: null },
        ]),
      }),
    );
    expect(result).toContain("Tables:");
    expect(result).toContain("Views:");
  });

  it("formats byte sizes", async () => {
    const result = await listTablesHandler(
      {},
      makeProvider({
        listTables: vi
          .fn()
          .mockResolvedValue([{ name: "logs", type: "table", rowCount: 0, sizeBytes: 1536000 }]),
      }),
    );
    expect(result).toContain("MB");
  });
});
