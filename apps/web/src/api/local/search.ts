import type { SearchLocalDatabase } from "@packages/api/hooks/graphql/adapters/adapter.type";
import { User } from "@packages/api/local/schemas";
import { eq } from "drizzle-orm";
import { localDB } from "@/api/local/db";

export const simulateLocalSearch = async <Input, Result>(
  simulate: (
    database: SearchLocalDatabase,
    ownerPublicId: string,
    input: Input
  ) => Promise<Result>,
  input: Input
): Promise<Result> => {
  if (!localDB.isReady) await localDB.ensureReady();
  const owner = await localDB.query.User.findFirst({
    where: eq(User.isLoggedIn, true),
  });
  const result = await simulate(
    localDB as SearchLocalDatabase,
    owner?.publicId ?? "",
    input
  );
  const current = await localDB.query.User.findFirst({
    where: eq(User.isLoggedIn, true),
  });
  if (current?.publicId !== owner?.publicId)
    throw new DOMException("Search session changed", "AbortError");
  return result;
};

export const syncLocalSearch = async (
  sync: (ownerPublicId: string) => Promise<void>
): Promise<void> => {
  if (!localDB.isReady) await localDB.ensureReady();
  const owner = await localDB.query.User.findFirst({
    where: eq(User.isLoggedIn, true),
  });
  await sync(owner?.publicId ?? "");
};
