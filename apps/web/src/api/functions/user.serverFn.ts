import { NotegicAPIError } from "@packages/api/exceptions";
import {
  GetMeRequest,
  GetMeResponse,
  GetUserDataRequest,
  GetUserDataResponse,
  GetUserDataResponseSchema,
  UpdateMeRequest,
  UpdateMeResponse,
} from "@packages/api/interfaces/user.interface";
import { isJsonResponse } from "@packages/lib/json/isJsonContext";
import { APIURLPathDictionary, CurrentAPIBaseURL } from "@packages/lib/url/api";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/start-server-core/request-response";
import { forwardUpstreamSetCookies } from "@/api/functions/helpers/cookie";
import { format } from "@/api/functions/helpers/format";

const GetUserDataRpc = createServerFn({ method: "GET" })
  .inputValidator((data: GetUserDataRequest) => data)
  .handler(async ({ data: request }): Promise<GetUserDataResponse> => {
    const inboundCookie = getRequestHeader("cookie");
    const userAgent =
      request.header?.userAgent ?? getRequestHeader("User-Agent") ?? "unknown";
    const response = await fetch(
      `${import.meta.env.VITE_API_DOMAIN_URL}/${CurrentAPIBaseURL}/${APIURLPathDictionary.user.getUserData}`,
      {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": userAgent,
          "X-CSRF-Token":
            getRequestHeader("X-CSRF-Token") ?? request.header?.csrfToken ?? "",
          ...(inboundCookie ? { Cookie: inboundCookie } : {}),
        },
        credentials: "include",
      }
    );

    forwardUpstreamSetCookies(response);
    const formattedResponse = (await format(response)) as GetUserDataResponse;

    return formattedResponse;
  });

export const GetUserData = (request: GetUserDataRequest) =>
  GetUserDataRpc({ data: request });

const TryGetUserDataRpc = createServerFn({ method: "GET" })
  .inputValidator((data: GetUserDataRequest) => data)
  .handler(async ({ data: request }): Promise<boolean> => {
    try {
      const inboundCookie = getRequestHeader("cookie") ?? "";
      const hasAuthCookie = inboundCookie.split(";").some(cookie => {
        const separatorIndex = cookie.indexOf("=");
        if (separatorIndex < 1) return false;

        const name = cookie.slice(0, separatorIndex).trim();
        const value = cookie.slice(separatorIndex + 1).trim();

        return (
          (name === "accessToken" || name === "refreshToken") &&
          value.length > 0
        );
      });

      if (!hasAuthCookie) return false;

      const userAgent =
        request.header?.userAgent ??
        getRequestHeader("User-Agent") ??
        "unknown";
      const response = await fetch(
        `${import.meta.env.VITE_API_DOMAIN_URL}/${CurrentAPIBaseURL}/${APIURLPathDictionary.user.getUserData}`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            "User-Agent": userAgent,
            "X-CSRF-Token":
              getRequestHeader("X-CSRF-Token") ??
              request.header?.csrfToken ??
              "",
            Cookie: inboundCookie,
          },
          credentials: "include",
        }
      );

      forwardUpstreamSetCookies(response);
      if (
        response.status === 502 ||
        response.status === 503 ||
        response.status === 504
      ) {
        throw new TypeError("fetch failed");
      }
      if (!response.ok || !isJsonResponse(response)) return false;

      const parsedResponse = GetUserDataResponseSchema.safeParse(
        await format(response)
      );
      return (
        parsedResponse.success &&
        parsedResponse.data.success &&
        parsedResponse.data.exception === null
      );
    } catch (error) {
      if (error instanceof NotegicAPIError) {
        const status = error.unWrap.status;
        if (
          error.unWrap.reason === "InternalServerError" &&
          (status === 502 || status === 503 || status === 504)
        ) {
          throw error;
        }
        return false;
      }

      const message = error instanceof Error ? error.message.toLowerCase() : "";
      if (
        error instanceof TypeError ||
        message.includes("fetch failed") ||
        message.includes("failed to fetch")
      ) {
        throw error;
      }

      return false;
    }
  });

export const TryGetUserData = (request: GetUserDataRequest) =>
  TryGetUserDataRpc({ data: request });

const GetMeRpc = createServerFn({ method: "GET" })
  .inputValidator((data: GetMeRequest) => data)
  .handler(async ({ data: request }): Promise<GetMeResponse> => {
    const inboundCookie = getRequestHeader("cookie");
    const userAgent =
      request.header?.userAgent ?? getRequestHeader("User-Agent") ?? "unknown";
    const response = await fetch(
      `${import.meta.env.VITE_API_DOMAIN_URL}/${CurrentAPIBaseURL}/${APIURLPathDictionary.user.getMe}`,
      {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": userAgent,
          "X-CSRF-Token":
            getRequestHeader("X-CSRF-Token") ?? request.header?.csrfToken ?? "",
          ...(inboundCookie ? { Cookie: inboundCookie } : {}),
        },
        credentials: "include",
      }
    );

    forwardUpstreamSetCookies(response);
    const formattedResponse = (await format(response)) as GetMeResponse;

    return formattedResponse;
  });

export const GetMe = (request: GetMeRequest) => GetMeRpc({ data: request });

const UpdateMeRpc = createServerFn({ method: "POST" })
  .inputValidator((data: UpdateMeRequest) => data)
  .handler(async ({ data: request }): Promise<UpdateMeResponse> => {
    const inboundCookie = getRequestHeader("cookie");
    const userAgent =
      request.header?.userAgent ?? getRequestHeader("User-Agent") ?? "unknown";
    const response = await fetch(
      `${import.meta.env.VITE_API_DOMAIN_URL}/${CurrentAPIBaseURL}/${APIURLPathDictionary.user.updateMe}`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": userAgent,
          "X-CSRF-Token":
            getRequestHeader("X-CSRF-Token") ?? request.header?.csrfToken ?? "",
          ...(inboundCookie ? { Cookie: inboundCookie } : {}),
        },
        body: JSON.stringify(request.body),
        credentials: "include",
      }
    );

    forwardUpstreamSetCookies(response);
    const formattedResponse = (await format(response)) as UpdateMeResponse;

    return formattedResponse;
  });

export const UpdateMe = (request: UpdateMeRequest) =>
  UpdateMeRpc({ data: request });
