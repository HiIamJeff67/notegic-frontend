import { type ChildProcess, spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { client, connectDefaultClient } from "@packages/api/local/client";
import { User } from "@packages/api/local/schemas";
import { sidecarDriver } from "../../src/api/local/driver";
import {
  readBlockPackDocument,
  saveBlockPackDocument,
} from "./blockPackDocument";
import { initialize, readRootShelf, saveRootShelf } from "./db";

const token = "desktop-launch-token";
const timestamp = new Date("2026-01-01T00:00:00.000Z");

const stopSidecar = async (child: ChildProcess | undefined) => {
  if (!child || child.exitCode !== null) return;
  child.kill();
  await new Promise<void>(resolve => {
    child.once("exit", () => resolve());
  });
};

const startSidecar = async (
  databasePath?: string,
  apiOrigins?: string
): Promise<{
  child: ChildProcess;
  port: number;
}> => {
  const child = spawn(process.execPath, ["--import", "tsx", "server.ts"], {
    cwd: __dirname,
    env: {
      ...process.env,
      NOTEGIC_SIDECAR_TOKEN: token,
      NOTEGIC_SIDECAR_PORT: "0",
      ...(databasePath ? { NOTEGIC_LOCAL_DATABASE_PATH: databasePath } : {}),
      ...(apiOrigins ? { NOTEGIC_API_ORIGINS: apiOrigins } : {}),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  const port = await new Promise<number>((resolve, reject) => {
    let output = "";
    const timer = setTimeout(() => {
      reject(new Error(`sidecar did not report a port: ${output}`));
    }, 20_000);
    child.stdout?.on("data", (chunk: Buffer) => {
      output += chunk.toString();
      const match = /port (\d+)/.exec(output);
      if (!match) return;
      clearTimeout(timer);
      resolve(Number(match[1]));
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      output += chunk.toString();
    });
    child.once("error", error => {
      clearTimeout(timer);
      reject(error);
    });
    child.once("exit", code => {
      clearTimeout(timer);
      reject(new Error(`sidecar exited ${code}: ${output}`));
    });
  });

  return { child, port };
};

const authorized = (port: number) =>
  fetch(`http://127.0.0.1:${port}/`, {
    headers: { Authorization: `Bearer ${token}` },
  });

describe("desktop driver sidecar", () => {
  let child: ChildProcess | undefined;
  let port = 0;

  beforeAll(async () => {
    const started = await startSidecar();
    child = started.child;
    port = started.port;
  });

  afterAll(async () => {
    await stopSidecar(child);
  });

  it("rejects a request that lacks the launch token", async () => {
    const response = await fetch(`http://127.0.0.1:${port}/`);
    expect(response.status).toBe(401);
  });

  it("accepts the launch token", async () => {
    const response = await authorized(port);
    expect(response.status).toBe(204);
  });
});

describe("desktop remote requests", () => {
  let upstream: Server;
  let sidecar: Awaited<ReturnType<typeof startSidecar>>;
  let origin: string;
  let calls: {
    accept?: string;
    authorization?: string;
    cookie?: string;
    origin?: string;
    body: string;
  }[];

  beforeAll(async () => {
    upstream = createServer(async (incoming, response) => {
      let body = "";
      for await (const chunk of incoming) body += String(chunk);
      calls.push({
        accept: incoming.headers.accept,
        authorization: incoming.headers.authorization,
        cookie: incoming.headers.cookie,
        origin: incoming.headers.origin,
        body,
      });
      if (incoming.url === "/redirect") {
        response.writeHead(302, { location: "https://example.invalid/steal" });
      } else {
        response.writeHead(429, {
          "content-type": "application/json",
          "retry-after": "3",
        });
      }
      response.end(JSON.stringify({ reason: "fixture" }));
    });
    await new Promise<void>(resolve =>
      upstream.listen(0, "127.0.0.1", resolve)
    );
    const address = upstream.address();
    if (!address || typeof address === "string")
      throw new Error("fixture port missing");
    origin = `http://127.0.0.1:${address.port}`;
    sidecar = await startSidecar(undefined, origin);
  });
  beforeEach(() => {
    calls = [];
  });
  afterAll(async () => {
    await stopSidecar(sidecar?.child);
    await new Promise<void>(resolve => upstream.close(() => resolve()));
  });

  const send = (
    url: string,
    headers: Record<string, string> = {},
    authorized = true
  ) =>
    fetch(`http://127.0.0.1:${sidecar.port}/request`, {
      method: "POST",
      headers: {
        ...(authorized ? { Authorization: `Bearer ${token}` } : {}),
        "X-Notegic-Request": JSON.stringify({ url, method: "POST", headers }),
      },
      body: JSON.stringify({ name: "Desk" }),
    });

  it("preserves the API response and sends only the upstream bearer", async () => {
    const response = await send(`${origin}/v1/root-shelves`, {
      accept: "application/graphql-response+json,application/json;q=0.9",
      authorization: "Bearer access-fixture",
      "content-type": "application/json",
    });
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("3");
    await expect(response.json()).resolves.toEqual({ reason: "fixture" });
    expect(calls).toEqual([
      {
        accept: "application/graphql-response+json,application/json;q=0.9",
        authorization: "Bearer access-fixture",
        cookie: undefined,
        origin: undefined,
        body: '{"name":"Desk"}',
      },
    ]);
  });

  it("rejects unauthenticated forwarding, untrusted destinations and cookie headers", async () => {
    expect((await send(`${origin}/`, {}, false)).status).toBe(401);
    expect((await send("https://example.invalid/")).status).toBe(400);
    expect((await send(`${origin}/`, { cookie: "fixture" })).status).toBe(400);
    expect(calls).toEqual([]);
  });

  it("does not follow an upstream redirect with credentials", async () => {
    const response = await send(`${origin}/redirect`, {
      authorization: "Bearer access-fixture",
    });
    expect(response.status).toBe(502);
    expect(response.headers.get("X-Notegic-Transport-Error")).toBe("1");
    expect(calls).toHaveLength(1);
  });
});

const sql = (
  port: number,
  clientId: string,
  statement: string,
  params: unknown[] = [],
  method = "run"
) =>
  fetch(`http://127.0.0.1:${port}/sql`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      clientId,
      sql: statement,
      params,
      method,
    }),
  });

describe("desktop driver sql", () => {
  it.each([
    "direct",
    "default",
  ])("isolates %s client transactions and an outside write from a rollback", async kind => {
    const directory = mkdtempSync(path.join(tmpdir(), "notegic-client-tx-"));
    const filePath = path.join(directory, "notegic.sqlite");
    const opened = await initialize(filePath);
    opened.close();
    const started = await startSidecar(filePath);
    const driver = sidecarDriver({ port: started.port, token });
    const local =
      kind === "default" ? connectDefaultClient(driver) : client(driver);
    const aye = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const bee = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    const see = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    let entered!: () => void;
    const ready = new Promise<void>(resolve => {
      entered = resolve;
    });
    let release!: () => void;
    const pending = new Promise<void>(resolve => {
      release = resolve;
    });
    const first = local.transaction(async tx => {
      await tx
        .insert(User)
        .values({
          publicId: aye,
          name: "aye",
          displayName: "Aye",
          email: "aye@example.invalid",
          isLoggedIn: false,
        })
        .run();
      entered();
      await pending;
      throw new Error("fixture rollback");
    });
    const failed = expect(first).rejects.toThrow();
    try {
      await ready;
      const second = local.transaction(async tx => {
        await tx
          .insert(User)
          .values({
            publicId: bee,
            name: "bee",
            displayName: "Bee",
            email: "bee@example.invalid",
            isLoggedIn: false,
          })
          .run();
      });
      const outside = local
        .insert(User)
        .values({
          publicId: see,
          name: "see",
          displayName: "See",
          email: "see@example.invalid",
          isLoggedIn: false,
        })
        .run();
      release();
      await failed;
      await Promise.all([second, outside]);
      const rows = await local
        .select({ publicId: User.publicId })
        .from(User)
        .all();
      expect(rows.map(row => row.publicId).sort()).toEqual([bee, see]);
    } finally {
      release();
      await stopSidecar(started.child);
    }
  }, 30_000);
  it("runs a statement on the open database", async () => {
    const directory = mkdtempSync(path.join(tmpdir(), "notegic-sql-"));
    const filePath = path.join(directory, "notegic.sqlite");
    const opened = await initialize(filePath);
    opened.close();
    const started = await startSidecar(filePath);
    try {
      const response = await sql(
        started.port,
        "reader",
        "select 1 as value",
        [],
        "get"
      );
      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({ rows: [1] });
    } finally {
      await stopSidecar(started.child);
    }
  }, 60_000);

  it("keeps another client's statement outside an open transaction", async () => {
    const directory = mkdtempSync(path.join(tmpdir(), "notegic-sql-tx-"));
    const filePath = path.join(directory, "notegic.sqlite");
    const opened = await initialize(filePath);
    opened.close();
    const started = await startSidecar(filePath);
    const insert =
      "insert into UserTable (public_id, name, display_name, email, is_logged_in) values (?, ?, ?, ?, 0)";
    const aye = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const bee = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    try {
      expect((await sql(started.port, "a", "begin")).status).toBe(200);
      const pending = sql(started.port, "b", insert, [
        bee,
        "bee",
        "Bee",
        "bee@example.invalid",
      ]);
      expect(
        (
          await sql(started.port, "a", insert, [
            aye,
            "aye",
            "Aye",
            "aye@example.invalid",
          ])
        ).status
      ).toBe(200);
      expect((await sql(started.port, "a", "rollback")).status).toBe(200);
      expect((await pending).status).toBe(200);
      const selected = await sql(
        started.port,
        "a",
        "select public_id from UserTable order by public_id",
        [],
        "all"
      );
      await expect(selected.json()).resolves.toEqual({ rows: [[bee]] });
    } finally {
      await stopSidecar(started.child);
    }
  }, 60_000);

  it("rolls an idle transaction back", async () => {
    const directory = mkdtempSync(path.join(tmpdir(), "notegic-sql-idle-"));
    const filePath = path.join(directory, "notegic.sqlite");
    const opened = await initialize(filePath);
    opened.close();
    const started = await startSidecar(filePath);
    const aye = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    try {
      expect((await sql(started.port, "a", "begin")).status).toBe(200);
      expect(
        (
          await sql(
            started.port,
            "a",
            "insert into UserTable (public_id, name, display_name, email, is_logged_in) values (?, ?, ?, ?, 0)",
            [aye, "cee", "Cee", "cee@example.invalid"]
          )
        ).status
      ).toBe(200);
      await new Promise(resolve => setTimeout(resolve, 5_500));
      const selected = await sql(
        started.port,
        "a",
        "select public_id from UserTable where public_id = ?",
        [aye],
        "all"
      );
      await expect(selected.json()).resolves.toEqual({ rows: [] });
    } finally {
      await stopSidecar(started.child);
    }
  }, 20_000);
});

describe("desktop driver sidecar restart", () => {
  it("keeps the shelf and document after the sidecar process is killed", async () => {
    const directory = mkdtempSync(path.join(tmpdir(), "notegic-sidecar-"));
    const filePath = path.join(directory, "notegic.sqlite");
    const shelfId = "11111111-1111-4111-8111-111111111111";
    const blockPackId = "22222222-2222-4222-8222-222222222222";
    const update = Uint8Array.from([1, 2, 3, 4]);
    const stateVector = Uint8Array.from([9, 8]);
    const opened = await initialize(filePath);
    saveRootShelf(opened.db, {
      id: shelfId,
      name: "Desk",
      createdAt: timestamp,
      updatedAt: timestamp,
      lastAnalyzedAt: timestamp,
    });
    opened.db.$client
      .prepare(
        "INSERT INTO SubShelfTable (id,root_shelf_id,name,path,updated_at,created_at) VALUES (?,?,'Sub','[]',0,0)"
      )
      .run("document-sub", shelfId);
    opened.db.$client
      .prepare(
        "INSERT INTO BlockPackTable (id,parent_sub_shelf_id,name,updated_at,created_at) VALUES (?,?,'Pack',0,0)"
      )
      .run(blockPackId, "document-sub");
    saveBlockPackDocument(opened.db, {
      blockPackId,
      update,
      stateVector,
      needsFlush: true,
      updatedAt: timestamp,
    });
    opened.close();

    const first = await startSidecar(filePath);
    expect((await authorized(first.port)).status).toBe(204);
    await stopSidecar(first.child);

    const second = await startSidecar(filePath);
    expect((await authorized(second.port)).status).toBe(204);
    await stopSidecar(second.child);

    const reopened = await initialize(filePath);
    const shelf = readRootShelf(reopened.db, shelfId);
    const document = readBlockPackDocument(reopened.db, blockPackId);
    reopened.close();

    expect(shelf).toMatchObject({ id: shelfId, name: "Desk" });
    expect(Array.from(document?.update ?? [])).toEqual(Array.from(update));
    expect(Array.from(document?.stateVector ?? [])).toEqual(
      Array.from(stateVector)
    );
  }, 60_000);
});
