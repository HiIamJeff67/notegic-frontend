import { sidecarDriver } from "@/api/local/driver";

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("SQL binary parameters and rows preserve byte slices without browser Buffer", async () => {
  const requests: RequestInit[] = [];
  globalThis.fetch = jest.fn(async (_url, init) => {
    requests.push(init!);
    return new Response(
      JSON.stringify({
        rows: [[{ type: "Buffer", data: [0, 255, 128] }, "text", 7]],
      })
    );
  });
  const bytes = Uint8Array.from([88, 0, 255, 128, 99]);
  const result = await sidecarDriver({ port: 12345, token: "fixture" }).execute(
    "select ?",
    [bytes.subarray(1, 4)],
    "all"
  );
  expect(JSON.parse(requests[0].body as string).params).toEqual([
    { type: "Buffer", data: [0, 255, 128] },
  ]);
  expect(result.rows).toEqual([[Uint8Array.from([0, 255, 128]), "text", 7]]);
});

test("an open transaction keeps a connection while other requests wait for its lock", async () => {
  const sent: string[] = [];
  let releaseLock = () => {};
  const lock = new Promise<void>(resolve => {
    releaseLock = resolve;
  });
  globalThis.fetch = jest.fn(async (_url, init) => {
    const { sql } = JSON.parse(init!.body as string) as { sql: string };
    sent.push(sql);
    if (sql === "select 1") await lock;
    return new Response(JSON.stringify({ rows: [] }));
  });
  const session = { port: 12345, token: "fixture" };
  const transaction = sidecarDriver(session);
  const other = sidecarDriver(session);

  await transaction.execute("begin", [], "run");
  const reads = Array.from({ length: 6 }, () =>
    other.execute("select 1", [], "all")
  );
  await transaction.execute("insert", [], "run");
  await transaction.execute("commit", [], "run");
  expect(sent.filter(sql => sql === "select 1")).toHaveLength(5);

  releaseLock();
  await Promise.all(reads);
  expect(sent.filter(sql => sql === "select 1")).toHaveLength(6);
});

test("an earlier transaction's late commit does not release the next transaction's connection", async () => {
  const sent: string[] = [];
  let releaseLock = () => {};
  const lock = new Promise<void>(resolve => {
    releaseLock = resolve;
  });
  let answerCommit = () => {};
  const commitAnswered = new Promise<void>(resolve => {
    answerCommit = resolve;
  });
  globalThis.fetch = jest.fn(async (_url, init) => {
    const { clientId, sql } = JSON.parse(init!.body as string) as {
      clientId: string;
      sql: string;
    };
    sent.push(sql);
    if (sql === "select 1") await lock;
    if (sql === "commit" && clientId === firstId) await commitAnswered;
    return new Response(JSON.stringify({ rows: [] }));
  });
  const session = { port: 12345, token: "fixture" };
  const first = sidecarDriver(session);
  const second = sidecarDriver(session);
  const other = sidecarDriver(session);
  await first.execute("probe", [], "get");
  const firstId = JSON.parse(
    (globalThis.fetch as jest.Mock).mock.calls[0][1].body
  ).clientId as string;

  await first.execute("begin", [], "run");
  const commit = first.execute("commit", [], "run");
  await second.execute("begin", [], "run");
  answerCommit();
  await commit;
  const reads = Array.from({ length: 5 }, () =>
    other.execute("select 1", [], "all")
  );
  await second.execute("insert", [], "run");
  expect(sent).toContain("insert");

  await second.execute("commit", [], "run");
  releaseLock();
  await Promise.all(reads);
});
