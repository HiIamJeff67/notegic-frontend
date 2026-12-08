import { request as requestRemote } from "@/api/functions/helpers/request";
import type {
  GetMeRequest,
  GetMeResponse,
  GetUserDataRequest,
  GetUserDataResponse,
  UpdateMeRequest,
  UpdateMeResponse,
} from "@packages/api/interfaces/user.interface";
import { APIURLPathDictionary, CurrentAPIBaseURL } from "@packages/lib/url/api";
import { getAccessToken } from "@/api/tokens/accessToken";

export const GetUserData = async (
  request: GetUserDataRequest
): Promise<GetUserDataResponse> => {
  const userAgent =
    request.header?.userAgent ??
    (typeof navigator !== "undefined" ? navigator.userAgent : "unknown");
  const response = await requestRemote(
    `${APIURLPathDictionary.origin()}/${CurrentAPIBaseURL}/${APIURLPathDictionary.user.getUserData}`,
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

  return (await response.json()) as GetUserDataResponse;
};

export const GetMe = async (request: GetMeRequest): Promise<GetMeResponse> => {
  const userAgent =
    request.header?.userAgent ??
    (typeof navigator !== "undefined" ? navigator.userAgent : "unknown");
  const response = await requestRemote(
    `${APIURLPathDictionary.origin()}/${CurrentAPIBaseURL}/${APIURLPathDictionary.user.getMe}`,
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

  return (await response.json()) as GetMeResponse;
};

export const TryGetUserData = async (
  request: GetUserDataRequest
): Promise<boolean> => {
  if (getAccessToken().length === 0) return false;

  const response = await GetUserData(request);

  return response.success === true && response.exception == null;
};

export const UpdateMe = async (
  request: UpdateMeRequest
): Promise<UpdateMeResponse> => {
  const userAgent =
    request.header?.userAgent ??
    (typeof navigator !== "undefined" ? navigator.userAgent : "unknown");
  const response = await requestRemote(
    `${APIURLPathDictionary.origin()}/${CurrentAPIBaseURL}/${APIURLPathDictionary.user.updateMe}`,
    {
      method: "PUT",
      headers: {
        ...(getAccessToken()
          ? { Authorization: `Bearer ${getAccessToken()}` }
          : {}),
        "Content-Type": "application/json",
        "User-Agent": userAgent,
      },
      body: JSON.stringify(request.body),
      credentials: "omit",
    }
  );

  return (await response.json()) as UpdateMeResponse;
};
