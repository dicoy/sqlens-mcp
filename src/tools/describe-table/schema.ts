import { z } from "zod";

export const InputSchema = z.object({
  table: z.string().min(1).describe("Table or view name to describe"),
  connection: z
    .string()
    .optional()
    .describe("Named connection to use. Defaults to the default connection."),
});

export type Input = z.infer<typeof InputSchema>;
