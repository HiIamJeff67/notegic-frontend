import {
  NotegicAPIError,
  NotegicException,
  NotegicExceptionSchema,
  isAuthenticationFailureReason,
} from "@packages/api/exceptions";
import { FetchClientExceptions } from "@packages/api/exceptions/client/fetch.exception";
import { NotegicFetchError } from "@packages/api/exceptions/errors/fetch.error";
import { getAccessToken, setAccessToken } from "../../tokens/accessToken";
import { readNativeSession } from "../../../invocations/nativeAuth.invocation";
import { sidecarSession } from "../../../invocations/sidecar.invocation";

let renewal:
  | { token: string; promise: ReturnType<typeof readNativeSession> }
  | undefined;

export const request = async (
  url: string,
  init: RequestInit = {}
): Promise<Response> => {
  const session = await sidecarSession();
  const upstream = new Request(url, init);
  const body =
    upstream.body === null ? undefined : await upstream.arrayBuffer();
  let renewed = false;

  while (true) {
    const response = await fetch(`http://127.0.0.1:${session.port}/request`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.token}`,
        "Content-Type": "application/octet-stream",
        "X-Notegic-Request": JSON.stringify({
          url: upstream.url,
          method: upstream.method,
          headers: Object.fromEntries(upstream.headers),
        }),
      },
      credentials: "omit",
      signal: init.signal,
      body,
    });

    if (response.headers.get("X-Notegic-Transport-Error") === "1") {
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
      const exception =
        typeof payload === "object" &&
        payload !== null &&
        "exception" in payload
          ? NotegicExceptionSchema.safeParse(payload.exception)
          : graphqlError
            ? NotegicExceptionSchema.safeParse({
                ...graphqlError.extensions,
                message: graphqlError.message,
              })
            : undefined;
      const graphqlStatus = graphqlError?.extensions?.httpStatus;
      const status = !response.ok
        ? response.status
        : typeof graphqlStatus === "number" &&
            graphqlStatus >= 400 &&
            graphqlStatus < 600
          ? graphqlStatus
          : 500;
      const token = upstream.headers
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
          upstream.headers.set("Authorization", `Bearer ${next.accessToken}`);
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
