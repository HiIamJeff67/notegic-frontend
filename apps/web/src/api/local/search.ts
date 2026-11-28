import type { SearchLocalDatabase } from "@packages/api/hooks/graphql/adapters/adapter.type";
import { User } from "@packages/api/local/schemas";
import { eq } from "drizzle-orm";
import { localDB } from "./db";

export const simulateLocalSearch = async <Input, Result>(
  simulate: (
    database: SearchLocalDatabase,
    owner: string,
    input: Input
  ) => Promise<Result>,
  input: Input
): Promise<Result> => {
  if (!localDB.isReady) await localDB.ensureReady();
  const owner = await localDB.query.User.findFirst({
    where: eq(User.isLoggedIn, true),
  });
  const result = await simulate(localDB, owner?.publicId ?? "", input);
  const current = await localDB.query.User.findFirst({
    where: eq(User.isLoggedIn, true),
  });
  if (current?.publicId !== owner?.publicId)
    throw new DOMException("Search session changed", "AbortError");
  return result;
};
