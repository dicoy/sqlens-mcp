import { z } from "zod";

export const InputSchema = z.object({});
export type Input = z.infer<typeof InputSchema>;
