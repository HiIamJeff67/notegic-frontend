import {
  isAuthenticationFailureReason,
  NotegicAPIError,
  NotegicException,
  NotegicExceptionSchema,
} from "@packages/api/exceptions";
import { FetchClientExceptions } from "@packages/api/exceptions/client/fetch.exception";
import { NotegicFetchError } from "@packages/api/exceptions/errors/fetch.error";
import { fetch as nativeFetch } from "@tauri-apps/plugin-http";
import { readNativeSession } from "@/invocations/nativeAuth.invocation";
import { getAccessToken, setAccessToken } from "@/api/tokens/accessToken";

let renewal:
  | { token: string; promise: ReturnType<typeof readNativeSession> }
  | undefined;

const allowedHeaders = new Set([
  "accept",
  "authorization",
  "content-type",
  "user-agent",
  "idempotency-key",
  "x-turnstile-token",
]);
const allowedMethods = new Set([
  "GET",
  "HEAD",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
]);

const isObjectStorageRequest = (url: URL, method: string) =>
  method === "GET" &&
  url.searchParams.has("X-Amz-Signature") &&
  ((url.protocol === "https:" &&
    url.hostname.endsWith(".r2.cloudflarestorage.com")) ||
    (url.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(url.hostname) &&
      url.port === "9000"));

export const request = async (
  url: string,
  init: RequestInit = {}
): Promise<Response> => {
  const upstream = new Request(url, init);
  const upstreamURL = new URL(upstream.url);
  if (upstreamURL.protocol === "blob:") {
    if (
      !allowedMethods.has(upstream.method) ||
      [...upstream.headers.keys()].some(
        key => !allowedHeaders.has(key.toLowerCase())
      )
    )
      throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());

    return fetch(upstream, { credentials: "omit", signal: init.signal });
  }

  const nativeHeaders = new Headers(init.headers);
  for (const [key, value] of upstream.headers) {
    if (!nativeHeaders.has(key)) nativeHeaders.set(key, value);
  }

  const objectStorageRequest = isObjectStorageRequest(
    upstreamURL,
    upstream.method
  );
  const isObjectStorageHost =
    upstreamURL.hostname.endsWith(".r2.cloudflarestorage.com") ||
    (["localhost", "127.0.0.1"].includes(upstreamURL.hostname) &&
      upstreamURL.port === "9000");
  if (
    !["http:", "https:"].includes(upstreamURL.protocol) ||
    upstreamURL.username !== "" ||
    upstreamURL.password !== "" ||
    upstreamURL.hash !== "" ||
    !allowedMethods.has(upstream.method) ||
    (isObjectStorageHost && !objectStorageRequest) ||
    (objectStorageRequest &&
      [...nativeHeaders.keys()].some(key => key !== "accept")) ||
    [...nativeHeaders.keys()].some(
      key => !allowedHeaders.has(key.toLowerCase())
    )
  )
    throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());

  nativeHeaders.set("Origin", "");

  const body =
    upstream.body === null ? undefined : await upstream.arrayBuffer();
  let renewed = false;

  while (true) {
    let response: Response;

    try {
      const timeout = AbortSignal.timeout(30_000);
      const signal = init.signal
        ? AbortSignal.any([init.signal, timeout])
        : timeout;
      response = await nativeFetch(upstream.url, {
        method: upstream.method,
        headers: nativeHeaders,
        credentials: "omit",
        maxRedirections: 0,
        connectTimeout: 30_000,
        signal,
        body,
      });
    } catch {
      if (init.signal?.aborted)
        throw new DOMException("The request was aborted.", "AbortError");

      throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
    }

    const graphql = /\/graphql\/?$/.test(upstream.url);
    const payload: unknown =
      !response.ok || graphql
        ? await response
            .clone()
            .json()
            .catch(() => undefined)
        : undefined;
    const graphqlError =
      graphql &&
      typeof payload === "object" &&
      payload !== null &&
      "errors" in payload &&
      Array.isArray(payload.errors) &&
      payload.errors.length > 0
        ? payload.errors[0]
        : undefined;

    if (!response.ok || graphqlError) {
      const responseException =
        typeof payload === "object" &&
        payload !== null &&
        "exception" in payload
          ? payload.exception
          : payload;
      const exception = graphqlError
        ? NotegicExceptionSchema.safeParse({
            ...graphqlError.extensions,
            message: graphqlError.message,
          })
        : NotegicExceptionSchema.safeParse(responseException);
      const graphqlStatus = graphqlError?.extensions?.httpStatus;
      const status = !response.ok
        ? response.status
        : typeof graphqlStatus === "number" &&
            graphqlStatus >= 400 &&
            graphqlStatus < 600
          ? graphqlStatus
          : 500;
      const token = nativeHeaders
        .get("Authorization")
        ?.replace(/^Bearer /i, "");

      if (
        !renewed &&
        status === 401 &&
        token &&
        exception?.success &&
        isAuthenticationFailureReason(exception.data.reason)
      ) {
        renewed = true;

        if (renewal?.token !== token)
          renewal = { token, promise: readNativeSession(token) };

        const pending = renewal;
        let next: Awaited<ReturnType<typeof readNativeSession>> | undefined;

        try {
          next = await pending.promise;
        } catch {
          if (renewal === pending) renewal = undefined;
        }

        if (![token, next?.accessToken].includes(getAccessToken())) {
          throw new DOMException("The desktop session changed.", "AbortError");
        }

        if (next?.signedIn && next.publicId && next.accessToken) {
          setAccessToken(next.accessToken);
          nativeHeaders.set("Authorization", `Bearer ${next.accessToken}`);
          continue;
        }
      }

      throw new NotegicAPIError(
        new NotegicException(
          exception?.success
            ? exception.data
            : {
                reason: "InternalServerError",
                domain: "Gateway",
                operation: "Request",
                message: "Unable to complete the API request.",
                retryable: false,
              },
          status
        )
      );
    }

    return response;
  }
};
