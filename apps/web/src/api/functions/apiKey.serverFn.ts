import type {
  CreateMyAPIKeyRequest,
  CreateMyAPIKeyResponse,
  ListMyAPIKeysRequest,
  ListMyAPIKeysResponse,
  RevokeMyAPIKeyRequest,
  RevokeMyAPIKeyResponse,
} from "@packages/api/interfaces/apiKey.interface";
import { APIURLPathDictionary, CurrentAPIBaseURL } from "@packages/lib/url/api";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/start-server-core/request-response";
import { forwardUpstreamSetCookies } from "@/api/functions/helpers/cookie";
import { format } from "@/api/functions/helpers/format";

const CreateMyAPIKeyRpc = createServerFn({ method: "POST" })
  .inputValidator((data: CreateMyAPIKeyRequest) => data)
  .handler(async ({ data: request }): Promise<CreateMyAPIKeyResponse> => {
    const inboundCookie = getRequestHeader("cookie");
    const response = await fetch(
      `${import.meta.env.VITE_API_DOMAIN_URL}/${CurrentAPIBaseURL}/${APIURLPathDictionary.apiKey.create}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent":
            request.header?.userAgent ??
            getRequestHeader("User-Agent") ??
            "unknown",
          "X-CSRF-Token":
            getRequestHeader("X-CSRF-Token") ?? request.header?.csrfToken ?? "",
          ...(inboundCookie ? { Cookie: inboundCookie } : {}),
        },
        body: JSON.stringify(request.body),
        credentials: "include",
      }
    );

    forwardUpstreamSetCookies(response);
    const formattedResponse = (await format(
      response
    )) as CreateMyAPIKeyResponse;

    return formattedResponse;
  });

export const CreateMyAPIKey = (request: CreateMyAPIKeyRequest) =>
  CreateMyAPIKeyRpc({ data: request });

const ListMyAPIKeysRpc = createServerFn({ method: "GET" })
  .inputValidator((data: ListMyAPIKeysRequest) => data)
  .handler(async ({ data: request }): Promise<ListMyAPIKeysResponse> => {
    const inboundCookie = getRequestHeader("cookie");
    const response = await fetch(
      `${import.meta.env.VITE_API_DOMAIN_URL}/${CurrentAPIBaseURL}/${APIURLPathDictionary.apiKey.list}`,
      {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "User-Agent":
            request.header?.userAgent ??
            getRequestHeader("User-Agent") ??
            "unknown",
          "X-CSRF-Token":
            getRequestHeader("X-CSRF-Token") ?? request.header?.csrfToken ?? "",
          ...(inboundCookie ? { Cookie: inboundCookie } : {}),
        },
        credentials: "include",
      }
    );

    forwardUpstreamSetCookies(response);
    const formattedResponse = (await format(response)) as ListMyAPIKeysResponse;

    return formattedResponse;
  });

export const ListMyAPIKeys = (request: ListMyAPIKeysRequest) =>
  ListMyAPIKeysRpc({ data: request });

const RevokeMyAPIKeyRpc = createServerFn({ method: "POST" })
  .inputValidator((data: RevokeMyAPIKeyRequest) => data)
  .handler(async ({ data: request }): Promise<RevokeMyAPIKeyResponse> => {
    const inboundCookie = getRequestHeader("cookie");
    const response = await fetch(
      `${import.meta.env.VITE_API_DOMAIN_URL}/${CurrentAPIBaseURL}/${APIURLPathDictionary.apiKey.revoke(request.param.publicId)}`,
      {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          "User-Agent":
            request.header?.userAgent ??
            getRequestHeader("User-Agent") ??
            "unknown",
          "X-CSRF-Token":
            getRequestHeader("X-CSRF-Token") ?? request.header?.csrfToken ?? "",
          ...(inboundCookie ? { Cookie: inboundCookie } : {}),
        },
        credentials: "include",
      }
    );

    forwardUpstreamSetCookies(response);
    const formattedResponse = (await format(
      response
    )) as RevokeMyAPIKeyResponse;

    return formattedResponse;
  });

export const RevokeMyAPIKey = (request: RevokeMyAPIKeyRequest) =>
  RevokeMyAPIKeyRpc({ data: request });
