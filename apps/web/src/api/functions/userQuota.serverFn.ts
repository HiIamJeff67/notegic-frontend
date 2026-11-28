import {
  GetMyQuotaRequest,
  GetMyQuotaResponse,
} from "@packages/api/interfaces/userQuota.interface";
import { APIURLPathDictionary, CurrentAPIBaseURL } from "@packages/lib/url/api";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/start-server-core/request-response";
import { forwardUpstreamSetCookies } from "@/api/functions/helpers/cookie";
import { format } from "@/api/functions/helpers/format";

const GetMyQuotaRpc = createServerFn({ method: "GET" })
  .inputValidator((data: GetMyQuotaRequest) => data)
  .handler(async ({ data: request }): Promise<GetMyQuotaResponse> => {
    const inboundCookie = getRequestHeader("cookie");
    const userAgent =
      request.header?.userAgent ?? getRequestHeader("User-Agent") ?? "unknown";
    const response = await fetch(
      `${import.meta.env.VITE_API_DOMAIN_URL}/${CurrentAPIBaseURL}/${APIURLPathDictionary.userQuota.getMyQuota}`,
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
    const formattedResponse = (await format(response)) as GetMyQuotaResponse;

    return formattedResponse;
  });

export const GetMyQuota = (request: GetMyQuotaRequest) =>
  GetMyQuotaRpc({ data: request });
