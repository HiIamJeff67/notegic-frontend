import { readFileSync } from "node:fs";
import path from "node:path";
import { UserPlan, UserRole, UserStatus } from "@api/interfaces/enums";
import { client } from "@api/local/client";
import { getSQLiteDriver } from "@api/local/driver";
import { UserRepository } from "@api/local/repositories/user.repository";
import { User } from "@api/local/schemas";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { refreshLoggedInMe } from "@api/hooks/user.hook";

const ownerPublicId = "33333333-3333-4333-8333-333333333333";
const otherOwnerPublicId = "99999999-9999-4999-8999-999999999999";
const at = new Date("2026-05-01T00:00:00.000Z");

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

const response = (publicId: string, displayName = "Owner123") => ({
  success: true as const,
  data: {
    publicId,
    name: "owner123",
    displayName,
    email: "owner@example.invalid",
    role: UserRole.Normal,
    plan: UserPlan.Free,
    status: UserStatus.Online,
    createdAt: at,
    updatedAt: at,
  },
  exception: null,
  embedded: { publicId },
});

test("refreshes the local user explicitly and deduplicates concurrent requests", async () => {
  const { local, sqlite } = openFixture();
  let finishRequest!: () => void;
  const remote = jest.fn(async () => {
    await new Promise<void>(resolve => (finishRequest = resolve));

    return response(ownerPublicId, "Updated1");
  });

  try {
    const first = refreshLoggedInMe(
      local,
      ownerPublicId,
      remote,
      {},
      () => true
    );
    const duplicate = refreshLoggedInMe(
      local,
      ownerPublicId,
      remote,
      {},
      () => true
    );

    expect(first).toBe(duplicate);
    finishRequest();
    await expect(first).resolves.toBe(true);
    expect(remote).toHaveBeenCalledTimes(1);
    await expect(UserRepository.GetLoggedIn(local)).resolves.toMatchObject({
      publicId: ownerPublicId,
      displayName: "Updated1",
    });
  } finally {
    sqlite.close();
  }
});

test("rejects a user refresh response scoped to another account", async () => {
  const { local, sqlite } = openFixture();

  try {
    await expect(
      refreshLoggedInMe(
        local,
        ownerPublicId,
        async () => response(otherOwnerPublicId),
        {},
        () => true
      )
    ).rejects.toThrow("NotPermitted");
    await expect(UserRepository.GetLoggedIn(local)).resolves.toMatchObject({
      publicId: ownerPublicId,
    });
  } finally {
    sqlite.close();
  }
});

test("does not apply a user response after the session changes accounts", async () => {
  const { local, sqlite } = openFixture();
  let current = true;
  let finishRequest!: () => void;

  try {
    const refresh = refreshLoggedInMe(
      local,
      ownerPublicId,
      async () => {
        await new Promise<void>(resolve => (finishRequest = resolve));

        return response(ownerPublicId, "Updated1");
      },
      {},
      () => current
    );
    current = false;
    finishRequest();

    await expect(refresh).resolves.toBe(false);
    await expect(UserRepository.GetLoggedIn(local)).resolves.toMatchObject({
      publicId: ownerPublicId,
      displayName: "Owner123",
    });
  } finally {
    sqlite.close();
  }
});
