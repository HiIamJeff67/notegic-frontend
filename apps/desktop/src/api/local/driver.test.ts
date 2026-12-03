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
