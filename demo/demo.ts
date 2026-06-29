import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DevDbError } from "../src/errors/index.js";
import type { ParsedConnections } from "../src/providers/connection-config.js";
import { SqliteProvider } from "../src/providers/sqlite.js";
import { describeTableHandler } from "../src/tools/describe-table/handler.js";
import { explainQueryHandler } from "../src/tools/explain-query/handler.js";
import { listConnectionsHandler } from "../src/tools/list-connections/handler.js";
import { listTablesHandler } from "../src/tools/list-tables/handler.js";
import { runQueryHandler } from "../src/tools/run-query/handler.js";

const DEMO_DIR = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(DEMO_DIR, "fixtures", "dev.db");

const c = {
  bold: (s: string) => `\x1b[1m${s}\x1b[0m`,
  dim: (s: string) => `\x1b[2m${s}\x1b[0m`,
  cyan: (s: string) => `\x1b[36m${s}\x1b[0m`,
  red: (s: string) => `\x1b[31m${s}\x1b[0m`,
};

function seed(dbPath: string): void {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new Database(dbPath);
  db.exec(`
    DROP TABLE IF EXISTS comments;
    DROP TABLE IF EXISTS posts;
    DROP TABLE IF EXISTS users;

    CREATE TABLE users (
      id         INTEGER PRIMARY KEY,
      name       TEXT    NOT NULL,
      email      TEXT    NOT NULL UNIQUE,
      role       TEXT    NOT NULL DEFAULT 'user',
      created_at TEXT    NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE posts (
      id         INTEGER PRIMARY KEY,
      user_id    INTEGER NOT NULL REFERENCES users(id),
      title      TEXT    NOT NULL,
      status     TEXT    NOT NULL DEFAULT 'draft',
      views      INTEGER NOT NULL DEFAULT 0,
      created_at TEXT    NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE comments (
      id         INTEGER PRIMARY KEY,
      post_id    INTEGER NOT NULL REFERENCES posts(id),
      user_id    INTEGER NOT NULL REFERENCES users(id),
      body       TEXT    NOT NULL,
      created_at TEXT    NOT NULL DEFAULT (datetime('now'))
    );

    CREATE UNIQUE INDEX idx_users_email      ON users(email);
    CREATE        INDEX idx_posts_user_id    ON posts(user_id);
    CREATE        INDEX idx_posts_status     ON posts(status);
    CREATE        INDEX idx_comments_post_id ON comments(post_id);
  `);

  const insertUser = db.prepare("INSERT INTO users (id, name, email, role) VALUES (?, ?, ?, ?)");
  for (const u of [
    [1, "Alice Chen",  "alice@example.com", "admin"],
    [2, "Bob Torres",  "bob@example.com",   "admin"],
    [3, "Carol Lee",   "carol@example.com",  "user"],
    [4, "David Kim",   "david@example.com",  "user"],
    [5, "Emma Patel",  "emma@example.com",   "user"],
    [6, "Frank Wu",    "frank@example.com",  "user"],
  ]) insertUser.run(...u);

  const insertPost = db.prepare(
    "INSERT INTO posts (id, user_id, title, status, views) VALUES (?, ?, ?, ?, ?)",
  );
  for (const p of [
    [1,  1, "Getting Started with MCP",     "published", 4823],
    [2,  1, "Building AI Agents",            "published", 3102],
    [3,  1, "Advanced MCP Patterns",         "draft",        0],
    [4,  2, "SQLite Performance Tips",       "published", 2918],
    [5,  2, "Database Indexing 101",         "published", 1844],
    [6,  3, "TypeScript Best Practices",     "published", 2371],
    [7,  3, "Node.js Internals",             "archived",   987],
    [8,  4, "Async Patterns in JS",          "published", 1563],
    [9,  4, "Stream Processing",             "draft",        0],
    [10, 5, "React Hooks Deep Dive",         "published", 2109],
    [11, 5, "State Management Showdown",     "draft",        0],
    [12, 6, "CSS Grid Mastery",              "published",  892],
  ]) insertPost.run(...p);

  const insertComment = db.prepare("INSERT INTO comments (post_id, user_id, body) VALUES (?, ?, ?)");
  for (const co of [
    [1,  3, "Great introduction!"],
    [1,  4, "Very helpful, thanks."],
    [1,  5, "Looking forward to more."],
    [2,  2, "Covered a lot of ground here."],
    [2,  6, "Solid overview."],
    [4,  1, "Needed this for a project I was working on."],
    [4,  3, "The PRAGMA tips were gold."],
    [5,  4, "Clear and concise."],
    [6,  2, "Well explained throughout."],
    [6,  5, "Good real-world examples."],
    [8,  1, "The async/await section is excellent."],
    [10, 3, "Hooks finally click for me."],
    [10, 6, "Deep but still accessible."],
    [12, 4, "CSS Grid is underrated."],
  ]) insertComment.run(...co);

  db.close();
}

async function section(label: string, fn: () => string | Promise<string>): Promise<void> {
  const fill = Math.max(2, 56 - label.length);
  console.log(`\n${c.cyan(c.bold("━━"))}  ${c.bold(label)}  ${c.dim("━".repeat(fill))}`);
  try {
    console.log(`\n${await fn()}`);
  } catch (err) {
    if (err instanceof DevDbError) {
      console.log(`\n${c.red("✗")}  ${c.bold(err.name)}: ${err.message}`);
    } else throw err;
  }
}

seed(DB_PATH);

const provider = new SqliteProvider(DB_PATH, "dev");

const connections: ParsedConnections = {
  default: { name: "dev", dialect: "sqlite", url: `sqlite://${DB_PATH}` },
  named: new Map([
    ["dev",     { name: "dev",     dialect: "sqlite",   url: `sqlite://${DB_PATH}` }],
    ["staging", { name: "staging", dialect: "postgres", url: "postgres://app:s3cr3t@staging.internal/myapp" }],
  ]),
};

console.log();
console.log(c.bold("╔══════════════════════════════════════════════════════════╗"));
console.log(c.bold("║") + "       sqlens-mcp  ·  what Claude sees from tool calls       " + c.bold("║"));
console.log(c.bold("╚══════════════════════════════════════════════════════════╝"));

await section("list_connections", () => listConnectionsHandler(connections));

await section("list_tables · dev", () => listTablesHandler({}, provider));

await section("describe_table · posts", () =>
  describeTableHandler({ table: "posts" }, provider),
);

await section("run_query · top authors by total views", () =>
  runQueryHandler(
    {
      sql: `SELECT u.name, COUNT(p.id) AS posts, COALESCE(SUM(p.views), 0) AS total_views
  FROM users u
  LEFT JOIN posts p ON p.user_id = u.id AND p.status = 'published'
  GROUP BY u.id, u.name
  ORDER BY total_views DESC`,
      max_rows: 50,
    },
    provider,
  ),
);

await section("explain_query · top posts by views", () =>
  explainQueryHandler(
    {
      sql: `SELECT p.title, u.name AS author
  FROM posts p
  JOIN users u ON u.id = p.user_id
  WHERE p.status = 'published'
  ORDER BY p.views DESC
  LIMIT 5`,
    },
    provider,
  ),
);

await provider.close();
console.log();
