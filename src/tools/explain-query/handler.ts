import type { IDbProvider } from "../../providers/db.js";
import type { Input } from "./schema.js";

export async function explainQueryHandler(input: Input, provider: IDbProvider): Promise<string> {
  const plan = await provider.explainQuery(input.sql, input.params);
  return `Query plan (${provider.dialect}):\n\n${plan}`;
}
