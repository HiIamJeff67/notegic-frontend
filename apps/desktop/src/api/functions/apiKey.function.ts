import { request as requestRemote } from "@/api/functions/helpers/request";
import type {
  CreateMyAPIKeyRequest,
  CreateMyAPIKeyResponse,
  ListMyAPIKeysRequest,
  ListMyAPIKeysResponse,
  RevokeMyAPIKeyRequest,
  RevokeMyAPIKeyResponse,
} from "@packages/api/interfaces/apiKey.interface";
import { APIURLPathDictionary, CurrentAPIBaseURL } from "@packages/lib/url/api";
import { getAccessToken } from "@/api/tokens/accessToken";

export const ListMyAPIKeys = async (
  request: ListMyAPIKeysRequest
): Promise<ListMyAPIKeysResponse> => {
  const response = await requestRemote(
    `${APIURLPathDictionary.origin()}/${CurrentAPIBaseURL}/${APIURLPathDictionary.apiKey.list}`,
    {
      method: "GET",
      headers: {
        ...(getAccessToken()
          ? { Authorization: `Bearer ${getAccessToken()}` }
          : {}),
        "Content-Type": "application/json",
        "User-Agent":
          request.header?.userAgent ??
          (typeof navigator !== "undefined"
            ? navigator.userAgent
            : "unknown") ??
          "unknown",
      },
      credentials: "omit",
    }
  );

  return (await response.json()) as ListMyAPIKeysResponse;
};

export const CreateMyAPIKey = async (
  request: CreateMyAPIKeyRequest
): Promise<CreateMyAPIKeyResponse> => {
  const response = await requestRemote(
    `${APIURLPathDictionary.origin()}/${CurrentAPIBaseURL}/${APIURLPathDictionary.apiKey.create}`,
    {
      method: "POST",
      headers: {
        ...(getAccessToken()
          ? { Authorization: `Bearer ${getAccessToken()}` }
          : {}),
        "Content-Type": "application/json",
        "User-Agent":
          request.header?.userAgent ??
          (typeof navigator !== "undefined"
            ? navigator.userAgent
            : "unknown") ??
          "unknown",
      },
      body: JSON.stringify(request.body),
      credentials: "omit",
    }
  );

  return (await response.json()) as CreateMyAPIKeyResponse;
};

export const RevokeMyAPIKey = async (
  request: RevokeMyAPIKeyRequest
): Promise<RevokeMyAPIKeyResponse> => {
  const response = await requestRemote(
    `${APIURLPathDictionary.origin()}/${CurrentAPIBaseURL}/${APIURLPathDictionary.apiKey.revoke(request.param.publicId)}`,
    {
      method: "DELETE",
      headers: {
        ...(getAccessToken()
          ? { Authorization: `Bearer ${getAccessToken()}` }
          : {}),
        "Content-Type": "application/json",
        "User-Agent":
          request.header?.userAgent ??
          (typeof navigator !== "undefined"
            ? navigator.userAgent
            : "unknown") ??
          "unknown",
      },
      credentials: "omit",
    }
  );

  return (await response.json()) as RevokeMyAPIKeyResponse;
};
