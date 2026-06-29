import { z } from "zod";

export const InputSchema = z.object({
  sql: z.string().min(1).describe("SELECT statement to explain"),
  params: z
    .array(z.union([z.string(), z.number(), z.boolean(), z.null()]))
    .optional()
    .describe("Positional parameters matching the query"),
  connection: z
    .string()
    .optional()
    .describe("Named connection to use. Defaults to the default connection."),
});

export type Input = z.infer<typeof InputSchema>;
