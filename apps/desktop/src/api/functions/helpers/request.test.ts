import { NotegicAPIError } from "@packages/api/exceptions";
import { NotegicFetchError } from "@packages/api/exceptions/errors/fetch.error";
import type { fetch as NativeFetch } from "@tauri-apps/plugin-http";
import { readNativeSession } from "@/invocations/nativeAuth.invocation";
import { getAccessToken, setAccessToken } from "@/api/tokens/accessToken";
import { request } from "@/api/functions/helpers/request";

jest.mock("@/invocations/nativeAuth.invocation", () => ({
  readNativeSession: jest.fn(),
}));

jest.mock("@tauri-apps/plugin-http", () => ({
  fetch: (input: Parameters<typeof NativeFetch>[0], init?: RequestInit) =>
    globalThis.fetch(input, init),
}));

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
  jest.mocked(readNativeSession).mockReset();
  setAccessToken("");
});

test("sends bearer credentials through the native HTTP client", async () => {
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
  expect(url).toBe("https://client.notegic.com/v1/root-shelves");
  expect(headers.get("authorization")).toBe("Bearer access-fixture");
  expect(headers.get("origin")).toBe("");
  expect(init.credentials).toBe("omit");
  expect(
    JSON.parse(new TextDecoder().decode(init.body as ArrayBuffer))
  ).toEqual({ name: "Desk" });
});

test("preserves the explicit user agent header", async () => {
  const fetchMock = jest.fn(async () => new Response("{}"));
  globalThis.fetch = fetchMock;
  await request("https://client.notegic.com/v1/realtime/ticket", {
    method: "POST",
    headers: { "User-Agent": "WebKit fixture" },
  });

  const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
  expect(new Headers(init.headers).get("User-Agent")).toBe("WebKit fixture");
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
  const [url, init] = fetchMock.mock.calls[0] as unknown as [
    string,
    RequestInit,
  ];
  const upstream = new Request(url, {
    method: init.method,
    headers: init.headers,
    body: init.body as ArrayBuffer,
  });
  const received = (await upstream.formData()).get("contentFile") as File;
  expect(received.name).toBe("note.bin");
  expect(new Uint8Array(await received.arrayBuffer())).toEqual(
    new Uint8Array([0, 255, 128, 65])
  );
});

test("rejects browser cookies and unsigned object-storage requests", async () => {
  const fetchMock = jest.fn(async () => new Response("{}"));
  globalThis.fetch = fetchMock;

  await expect(
    request("https://client.notegic.com/v1/users/me", {
      headers: { Cookie: "session=fixture" },
    })
  ).rejects.toBeInstanceOf(NotegicFetchError);
  await expect(
    request("https://account.r2.cloudflarestorage.com/materials/fixture")
  ).rejects.toBeInstanceOf(NotegicFetchError);
  expect(fetchMock).not.toHaveBeenCalled();
});

test("reports native transport failures without hiding upstream API errors", async () => {
  globalThis.fetch = jest.fn(async () => {
    throw new Error("offline");
  });
  await expect(
    request("https://client.notegic.com/v1/users/me")
  ).rejects.toBeInstanceOf(NotegicFetchError);
  globalThis.fetch = jest.fn(async () => new Response("{}", { status: 403 }));
  await expect(
    request("https://client.notegic.com/v1/users/me")
  ).rejects.toBeInstanceOf(NotegicAPIError);
});

test("parses top-level API exceptions returned by gateway middleware", async () => {
  globalThis.fetch = jest.fn(
    async () =>
      new Response(
        JSON.stringify({
          reason: "PermissionDeniedDueToInvalidRequestOriginDomain",
          domain: "Auth",
          operation: "Authorize",
          message: "The request origin is invalid",
          retryable: false,
        }),
        { status: 403 }
      )
  );

  await expect(
    request("https://client.notegic.com/v1/realtime/connection/ticket")
  ).rejects.toMatchObject({
    unWrap: {
      status: 403,
      reason: "PermissionDeniedDueToInvalidRequestOriginDomain",
    },
  });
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
  const headers = new Headers(retried.headers);
  expect(headers.get("authorization")).toBe("Bearer fresh-mutation");
  expect(headers.get("idempotency-key")).toBe("fixture-key");
  expect(getAccessToken()).toBe("fresh-mutation");
});

test("shares one renewal across concurrent authentication failures", async () => {
  setAccessToken("expired-concurrent");
  jest
    .mocked(readNativeSession)
    .mockResolvedValue(renewedSession("fresh-concurrent"));
  const fetchMock = jest.fn(
    async (_url: Parameters<typeof fetch>[0], init?: RequestInit) => {
      return new Headers(init?.headers).get("authorization") ===
        "Bearer fresh-concurrent"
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
      return new Headers(init?.headers).get("authorization") ===
        "Bearer fresh-after-failure"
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
