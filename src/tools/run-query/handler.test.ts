import { describe, expect, it, vi } from "vitest";
import { ReadOnlyViolationError } from "../../errors/index.js";
import type { IDbProvider } from "../../providers/db.js";
import { runQueryHandler } from "./handler.js";

const makeProvider = (overrides: Partial<IDbProvider> = {}): IDbProvider => ({
  dialect: "postgres",
  listTables: vi.fn(),
  describeTable: vi.fn(),
  runQuery: vi.fn().mockResolvedValue({
    columns: ["id", "name"],
    rows: [
      { id: 1, name: "Alice" },
      { id: 2, name: "Bob" },
    ],
    rowCount: 2,
    durationMs: 8,
  }),
  explainQuery: vi.fn(),
  close: vi.fn().mockResolvedValue(undefined),
  ...overrides,
});

describe("runQueryHandler", () => {
  it("shows column headers and data rows", async () => {
    const result = await runQueryHandler({ sql: "SELECT 1", max_rows: 50 }, makeProvider());
    expect(result).toContain("id");
    expect(result).toContain("name");
    expect(result).toContain("Alice");
    expect(result).toContain("Bob");
  });

  it("shows row count and timing", async () => {
    const result = await runQueryHandler({ sql: "SELECT 1", max_rows: 50 }, makeProvider());
    expect(result).toContain("2 rows");
    expect(result).toContain("8ms");
  });

  it("shows (no rows returned) for empty results", async () => {
    const result = await runQueryHandler(
      { sql: "SELECT 1", max_rows: 50 },
      makeProvider({
        runQuery: vi.fn().mockResolvedValue({ columns: [], rows: [], rowCount: 0, durationMs: 1 }),
      }),
    );
    expect(result).toContain("no rows");
  });

  it("notes truncation when result exceeds max_rows", async () => {
    const manyRows = Array.from({ length: 100 }, (_, i) => ({ id: i }));
    const result = await runQueryHandler(
      { sql: "SELECT 1", max_rows: 10 },
      makeProvider({
        runQuery: vi.fn().mockResolvedValue({
          columns: ["id"],
          rows: manyRows,
          rowCount: 100,
          durationMs: 5,
        }),
      }),
    );
    expect(result).toContain("showing 10 of 100");
  });

  it("propagates ReadOnlyViolationError for non-SELECT queries", async () => {
    await expect(
      runQueryHandler(
        { sql: "DELETE FROM users", max_rows: 50 },
        makeProvider({
          runQuery: vi.fn().mockRejectedValue(new ReadOnlyViolationError()),
        }),
      ),
    ).rejects.toThrow(ReadOnlyViolationError);
  });
});
