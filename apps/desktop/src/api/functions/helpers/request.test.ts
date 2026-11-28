import { NotegicFetchError } from "@packages/api/exceptions/errors/fetch.error";
import { NotegicAPIError } from "@packages/api/exceptions";
import { request } from "./request";
import { readNativeSession } from "../../../invocations/nativeAuth.invocation";
import { getAccessToken, setAccessToken } from "../../tokens/accessToken";

jest.mock("../../../invocations/nativeAuth.invocation", () => ({
  readNativeSession: jest.fn(),
}));

jest.mock("../../../invocations/sidecar.invocation", () => ({
  sidecarSession: async () => ({ port: 12345, token: "launch-fixture" }),
}));

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
  jest.mocked(readNativeSession).mockReset();
  setAccessToken("");
});

test("sends upstream credentials inside the authenticated sidecar request", async () => {
  const fetchMock = jest.fn(async () => new Response("{}"));
  globalThis.fetch = fetchMock;
  await request("https://client.notegic.com/v1/root-shelves", {
    method: "POST",
    headers: {
      Authorization: "Bearer access-fixture",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ name: "Desk" }),
  });
  const [url, init] = fetchMock.mock.calls[0] as unknown as [
    string,
    RequestInit,
  ];
  const headers = new Headers(init.headers);
  expect(url).toBe("http://127.0.0.1:12345/request");
  expect(headers.get("authorization")).toBe("Bearer launch-fixture");
  expect(init.credentials).toBe("omit");
  const metadata = JSON.parse(headers.get("X-Notegic-Request")!);
  expect(metadata.headers.authorization).toBe("Bearer access-fixture");
  expect(
    JSON.parse(new TextDecoder().decode(init.body as ArrayBuffer))
  ).toEqual({ name: "Desk" });
});

test("preserves multipart boundaries and binary material bytes", async () => {
  const fetchMock = jest.fn(async () => new Response("{}"));
  globalThis.fetch = fetchMock;
  const form = new FormData();
  form.append(
    "contentFile",
    new Blob([new Uint8Array([0, 255, 128, 65])]),
    "note.bin"
  );
  await request("https://client.notegic.com/v1/materials/fixture", {
    method: "PUT",
    body: form,
  });
  const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
  const metadata = JSON.parse(
    new Headers(init.headers).get("X-Notegic-Request")!
  );
  const upstream = new Request(metadata.url, {
    method: metadata.method,
    headers: metadata.headers,
    body: init.body,
  });
  const received = (await upstream.formData()).get("contentFile") as File;
  expect(received.name).toBe("note.bin");
  expect(new Uint8Array(await received.arrayBuffer())).toEqual(
    new Uint8Array([0, 255, 128, 65])
  );
});

test("reports a transport failure without hiding upstream API errors", async () => {
  globalThis.fetch = jest.fn(
    async () =>
      new Response(null, {
        status: 502,
        headers: { "X-Notegic-Transport-Error": "1" },
      })
  );
  await expect(
    request("https://client.notegic.com/v1/users/me")
  ).rejects.toBeInstanceOf(NotegicFetchError);
  globalThis.fetch = jest.fn(async () => new Response("{}", { status: 403 }));
  await expect(
    request("https://client.notegic.com/v1/users/me")
  ).rejects.toBeInstanceOf(NotegicAPIError);
});

const unauthorized = (reason = "Unauthorized") =>
  new Response(
    JSON.stringify({
      exception: {
        reason,
        domain: "Auth",
        operation: "Authenticate",
        message: "Session required",
        retryable: false,
      },
    }),
    { status: 401, headers: { "Content-Type": "application/json" } }
  );

const renewedSession = (accessToken: string) => ({
  signedIn: true,
  accessToken,
  publicId: "owner-fixture",
  name: "fixture",
  displayName: "Fixture",
  email: "fixture@example.invalid",
});

test("renews an expired bearer once and resends the same mutation body", async () => {
  setAccessToken("expired-mutation");
  jest
    .mocked(readNativeSession)
    .mockResolvedValue(renewedSession("fresh-mutation"));
  const fetchMock = jest
    .fn()
    .mockResolvedValueOnce(unauthorized())
    .mockResolvedValueOnce(new Response("{}"));
  globalThis.fetch = fetchMock;
  await request("https://client.notegic.com/v1/root-shelves/", {
    method: "POST",
    headers: {
      Authorization: "Bearer expired-mutation",
      "Idempotency-Key": "fixture-key",
    },
    body: JSON.stringify({ name: "Fixture" }),
  });
  expect(readNativeSession).toHaveBeenCalledWith("expired-mutation");
  expect(fetchMock).toHaveBeenCalledTimes(2);
  const initial = fetchMock.mock.calls[0][1] as RequestInit;
  const retried = fetchMock.mock.calls[1][1] as RequestInit;
  expect(retried.body).toEqual(initial.body);
  const metadata = JSON.parse(
    new Headers(retried.headers).get("X-Notegic-Request")!
  );
  expect(metadata.headers.authorization).toBe("Bearer fresh-mutation");
  expect(metadata.headers["idempotency-key"]).toBe("fixture-key");
  expect(getAccessToken()).toBe("fresh-mutation");
});

test("shares one renewal across concurrent authentication failures", async () => {
  setAccessToken("expired-concurrent");
  jest
    .mocked(readNativeSession)
    .mockResolvedValue(renewedSession("fresh-concurrent"));
  const fetchMock = jest.fn(
    async (_url: Parameters<typeof fetch>[0], init?: RequestInit) => {
      const metadata = JSON.parse(
        new Headers(init?.headers).get("X-Notegic-Request")!
      );
      return metadata.headers.authorization === "Bearer fresh-concurrent"
        ? new Response("{}")
        : unauthorized();
    }
  );
  globalThis.fetch = fetchMock;
  const init = { headers: { Authorization: "Bearer expired-concurrent" } };
  await Promise.all([
    request("https://client.notegic.com/v1/users/me", init),
    request("https://client.notegic.com/v1/root-shelves/fixture", init),
  ]);
  expect(readNativeSession).toHaveBeenCalledTimes(1);
  expect(fetchMock).toHaveBeenCalledTimes(4);
});

test("does not loop when the renewed token is rejected", async () => {
  setAccessToken("expired-rejected");
  jest
    .mocked(readNativeSession)
    .mockResolvedValue(renewedSession("fresh-rejected"));
  const fetchMock = jest.fn(async () => unauthorized());
  globalThis.fetch = fetchMock;
  await expect(
    request("https://client.notegic.com/v1/users/me", {
      headers: { Authorization: "Bearer expired-rejected" },
    })
  ).rejects.toBeInstanceOf(NotegicAPIError);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(readNativeSession).toHaveBeenCalledTimes(1);
});

test("does not renew public calls or business permission failures", async () => {
  globalThis.fetch = jest.fn(async () => unauthorized());
  await expect(
    request("https://client.notegic.com/v1/auth/login", { method: "POST" })
  ).rejects.toBeInstanceOf(NotegicAPIError);
  globalThis.fetch = jest.fn(async () =>
    unauthorized("PermissionDeniedDueToUserRole")
  );
  await expect(
    request("https://client.notegic.com/v1/users/me", {
      headers: { Authorization: "Bearer permission-fixture" },
    })
  ).rejects.toBeInstanceOf(NotegicAPIError);
  expect(readNativeSession).not.toHaveBeenCalled();
});

test("does not replay an old actor's request after the account changes", async () => {
  setAccessToken("expired-old-actor");
  jest.mocked(readNativeSession).mockImplementation(async () => {
    setAccessToken("different-actor");
    return renewedSession("fresh-old-actor");
  });
  const fetchMock = jest.fn(async () => unauthorized());
  globalThis.fetch = fetchMock;
  await expect(
    request("https://client.notegic.com/v1/root-shelves/", {
      method: "POST",
      headers: { Authorization: "Bearer expired-old-actor" },
      body: '{"name":"Fixture"}',
    })
  ).rejects.toMatchObject({ name: "AbortError" });
  expect(getAccessToken()).toBe("different-actor");
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test("keeps failed renewal as a non-retryable API error and allows a later renewal", async () => {
  setAccessToken("expired-renewal-failure");
  jest
    .mocked(readNativeSession)
    .mockRejectedValueOnce("renewal fixture failure")
    .mockResolvedValueOnce(renewedSession("fresh-after-failure"));
  globalThis.fetch = jest.fn(
    async (_url: Parameters<typeof fetch>[0], init?: RequestInit) => {
      const metadata = JSON.parse(
        new Headers(init?.headers).get("X-Notegic-Request")!
      );
      return metadata.headers.authorization === "Bearer fresh-after-failure"
        ? new Response("{}")
        : unauthorized();
    }
  );
  const init = { headers: { Authorization: "Bearer expired-renewal-failure" } };
  await expect(
    request("https://client.notegic.com/v1/users/me", init)
  ).rejects.toBeInstanceOf(NotegicAPIError);
  expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  await request("https://client.notegic.com/v1/users/me", init);
  expect(readNativeSession).toHaveBeenCalledTimes(2);
  expect(getAccessToken()).toBe("fresh-after-failure");
});

test("renews GraphQL authentication errors returned with HTTP 200", async () => {
  setAccessToken("expired-graphql");
  jest
    .mocked(readNativeSession)
    .mockResolvedValue(renewedSession("fresh-graphql"));
  const fetchMock = jest
    .fn()
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          errors: [
            {
              message: "Session required",
              extensions: {
                reason: "Unauthorized",
                domain: "Auth",
                operation: "SearchRootShelves",
                httpStatus: 401,
                retryable: false,
              },
            },
          ],
        })
      )
    )
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({ data: { searchRootShelves: { searchEdges: [] } } })
      )
    );
  globalThis.fetch = fetchMock;
  const response = await request("https://client.notegic.com/v1/graphql/", {
    method: "POST",
    headers: { Authorization: "Bearer expired-graphql" },
    body: "fixture-query",
  });
  expect(await response.json()).toEqual({
    data: { searchRootShelves: { searchEdges: [] } },
  });
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(readNativeSession).toHaveBeenCalledWith("expired-graphql");
});

test("does not treat a failed GraphQL search as an empty result", async () => {
  globalThis.fetch = jest.fn(
    async () =>
      new Response(
        JSON.stringify({
          data: null,
          errors: [
            {
              message: "Search unavailable",
              extensions: {
                reason: "InternalServerError",
                domain: "Search",
                operation: "SearchRootShelves",
                httpStatus: 503,
                retryable: true,
              },
            },
          ],
        })
      )
  );
  await expect(
    request("https://client.notegic.com/v1/graphql/", { method: "POST" })
  ).rejects.toMatchObject({
    unWrap: { reason: "InternalServerError", status: 503 },
  });
  expect(readNativeSession).not.toHaveBeenCalled();
});
