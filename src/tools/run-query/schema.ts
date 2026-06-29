import { z } from "zod";

export const InputSchema = z.object({
  sql: z
    .string()
    .min(1)
    .describe("SQL SELECT statement to execute. Only read-only queries are permitted."),
  params: z
    .array(z.union([z.string(), z.number(), z.boolean(), z.null()]))
    .optional()
    .describe(
      "Positional parameters for parameterized queries ($1/$2 in Postgres, ? in MySQL/SQLite)",
    ),
  max_rows: z
    .number()
    .int()
    .min(1)
    .max(500)
    .default(50)
    .describe("Maximum rows to return (default 50, max 500)"),
  connection: z
    .string()
    .optional()
    .describe("Named connection to use. Defaults to the default connection."),
});

export type Input = z.infer<typeof InputSchema>;
