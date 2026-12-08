import { readFileSync } from "node:fs";
import path from "node:path";
import { useGetMe } from "@api/hooks/user.hook";
import { client } from "@api/local/client";
import { getSQLiteDriver } from "@api/local/driver";
import { User } from "@api/local/schemas";
import { createQueryClient } from "@api/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { createElement } from "react";
import { renderToString } from "react-dom/server";

const ownerPublicId = "33333333-3333-4333-8333-333333333333";
test("current-user hook reads the signed-in profile from SQLite", async () => {
  const { local, sqlite } = openFixture();
  let query!: ReturnType<typeof useGetMe>;

  function Probe() {
    query = useGetMe(local, ownerPublicId);
    return null;
  }

  try {
    renderToString(
      createElement(
        QueryClientProvider,
        { client: createQueryClient() },
        createElement(Probe)
      )
    );

    await expect(query.refetch()).resolves.toMatchObject({
      data: {
        publicId: ownerPublicId,
        displayName: "Owner123",
        email: "owner@example.invalid",
      },
    });
  } finally {
    sqlite.close();
  }
});

const openFixture = () => {
  const sqlite = new Database(":memory:");
  sqlite.exec(
    readFileSync(path.resolve(__dirname, "../local/bootstrap.sql"), "utf8")
  );
  sqlite.pragma("foreign_keys = ON");
  const db = drizzle(sqlite);
  db.insert(User)
    .values({
      publicId: ownerPublicId,
      name: "owner123",
      displayName: "Owner123",
      email: "owner@example.invalid",
      isLoggedIn: true,
    })
    .run();

  return { local: client(getSQLiteDriver(sqlite)), sqlite };
};
