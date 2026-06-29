import { z } from "zod";

export const InputSchema = z.object({
  connection: z
    .string()
    .optional()
    .describe("Named connection to use. Defaults to the default connection."),
});

export type Input = z.infer<typeof InputSchema>;
