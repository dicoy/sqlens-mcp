import { describe, expect, it, vi } from "vitest";
import { TableNotFoundError } from "../../errors/index.js";
import type { IDbProvider } from "../../providers/db.js";
import { describeTableHandler } from "./handler.js";

const makeProvider = (overrides: Partial<IDbProvider> = {}): IDbProvider => ({
  dialect: "postgres",
  listTables: vi.fn(),
  describeTable: vi.fn().mockResolvedValue({
    name: "users",
    type: "table",
    columns: [
      { name: "id", type: "int4", nullable: false, defaultValue: null, primaryKey: true },
      { name: "email", type: "text", nullable: false, defaultValue: null, primaryKey: false },
      { name: "bio", type: "text", nullable: true, defaultValue: null, primaryKey: false },
    ],
    indexes: [],
    foreignKeys: [],
  }),
  runQuery: vi.fn(),
  explainQuery: vi.fn(),
  close: vi.fn().mockResolvedValue(undefined),
  ...overrides,
});

describe("describeTableHandler", () => {
  it("shows table name and columns", async () => {
    const result = await describeTableHandler({ table: "users" }, makeProvider());
    expect(result).toContain("Table: users");
    expect(result).toContain("id");
    expect(result).toContain("email");
  });

  it("marks primary key columns", async () => {
    const result = await describeTableHandler({ table: "users" }, makeProvider());
    expect(result).toContain("PK");
  });

  it("shows nullable vs not null", async () => {
    const result = await describeTableHandler({ table: "users" }, makeProvider());
    expect(result).toContain("NOT NULL");
    expect(result).toContain("NULL");
  });

  it("shows indexes when present", async () => {
    const provider = makeProvider({
      describeTable: vi.fn().mockResolvedValue({
        name: "users",
        type: "table",
        columns: [
          { name: "id", type: "int4", nullable: false, defaultValue: null, primaryKey: true },
        ],
        indexes: [{ name: "idx_users_email", columns: ["email"], unique: true }],
        foreignKeys: [],
      }),
    });
    const result = await describeTableHandler({ table: "users" }, provider);
    expect(result).toContain("Indexes:");
    expect(result).toContain("idx_users_email");
    expect(result).toContain("UNIQUE");
  });

  it("shows foreign keys when present", async () => {
    const provider = makeProvider({
      describeTable: vi.fn().mockResolvedValue({
        name: "orders",
        type: "table",
        columns: [
          { name: "user_id", type: "int4", nullable: false, defaultValue: null, primaryKey: false },
        ],
        indexes: [],
        foreignKeys: [{ column: "user_id", referencedTable: "users", referencedColumn: "id" }],
      }),
    });
    const result = await describeTableHandler({ table: "orders" }, provider);
    expect(result).toContain("Foreign keys:");
    expect(result).toContain("user_id");
    expect(result).toContain("users.id");
  });

  it("propagates TableNotFoundError", async () => {
    const provider = makeProvider({
      describeTable: vi.fn().mockRejectedValue(new TableNotFoundError("ghost")),
    });
    await expect(describeTableHandler({ table: "ghost" }, provider)).rejects.toThrow(
      TableNotFoundError,
    );
  });
});
