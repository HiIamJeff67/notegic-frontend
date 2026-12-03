import { request as requestRemote } from "@/api/functions/helpers/request";
import type {
  GetMyQuotaRequest,
  GetMyQuotaResponse,
} from "@packages/api/interfaces/userQuota.interface";
import { APIURLPathDictionary, CurrentAPIBaseURL } from "@packages/lib/url/api";
import { getAccessToken } from "@/api/tokens/accessToken";

export const GetMyQuota = async (
  request: GetMyQuotaRequest
): Promise<GetMyQuotaResponse> => {
  const userAgent =
    request.header?.userAgent ??
    (typeof navigator !== "undefined" ? navigator.userAgent : "unknown");
  const response = await requestRemote(
    `${APIURLPathDictionary.origin()}/${CurrentAPIBaseURL}/${APIURLPathDictionary.userQuota.getMyQuota}`,
    {
      method: "GET",
      headers: {
        ...(getAccessToken()
          ? { Authorization: `Bearer ${getAccessToken()}` }
          : {}),
        "Content-Type": "application/json",
        "User-Agent": userAgent,
      },
      credentials: "omit",
    }
  );

  return (await response.json()) as GetMyQuotaResponse;
};
