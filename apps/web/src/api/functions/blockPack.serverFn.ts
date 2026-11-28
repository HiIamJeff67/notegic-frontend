import {
  CreateBlockPackRequest,
  CreateBlockPackResponse,
  CreateBlockPacksRequest,
  CreateBlockPacksResponse,
  DeleteMyBlockPackByIdRequest,
  DeleteMyBlockPackByIdResponse,
  DeleteMyBlockPacksByIdsRequest,
  DeleteMyBlockPacksByIdsResponse,
  GetMyBlockPackByIdRequest,
  GetMyBlockPackByIdResponse,
  GetMyBlockPacksByParentSubShelfIdRequest,
  GetMyBlockPacksByParentSubShelfIdResponse,
  GetMyBlockPacksByRootShelfIdRequest,
  GetMyBlockPacksByRootShelfIdResponse,
  HardDeleteMyBlockPacksByIdsRequest,
  HardDeleteMyBlockPacksByIdsResponse,
  MoveMyBlockPackByIdRequest,
  MoveMyBlockPackByIdResponse,
  MoveMyBlockPacksByParentSubShelfIdRequest,
  MoveMyBlockPacksByParentSubShelfIdResponse,
  MoveMyBlockPacksByParentSubShelfIdsRequest,
  MoveMyBlockPacksByParentSubShelfIdsResponse,
  RestoreMyBlockPackByIdRequest,
  RestoreMyBlockPackByIdResponse,
  RestoreMyBlockPacksByIdsRequest,
  RestoreMyBlockPacksByIdsResponse,
  UpdateMyBlockPackByIdRequest,
  UpdateMyBlockPackByIdResponse,
  UpdateMyBlockPacksByIdsRequest,
  UpdateMyBlockPacksByIdsResponse,
} from "@packages/api/interfaces/blockPack.interface";
import { APIURLPathDictionary, CurrentAPIBaseURL } from "@packages/lib/url/api";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/start-server-core/request-response";
import { withoutPathParams } from "@/api/functions/helpers/body";
import { forwardUpstreamSetCookies } from "@/api/functions/helpers/cookie";
import { format } from "@/api/functions/helpers/format";

const GetMyBlockPackByIdRpc = createServerFn({ method: "GET" })
  .inputValidator((data: GetMyBlockPackByIdRequest) => data)
  .handler(async ({ data: request }): Promise<GetMyBlockPackByIdResponse> => {
    const { blockPackId, isDeleted = false } = request.param;
    const params = new URLSearchParams({ isDeleted: String(isDeleted) });
    let url = `${import.meta.env.VITE_API_DOMAIN_URL}/${CurrentAPIBaseURL}/${APIURLPathDictionary.blockPack.getMyBlockPackById(blockPackId)}?${params}`;
    const inboundCookie = getRequestHeader("cookie");
    const userAgent =
      request.header?.userAgent ?? getRequestHeader("User-Agent") ?? "unknown";
    const response = await fetch(url, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": userAgent,
        "X-CSRF-Token":
          getRequestHeader("X-CSRF-Token") ?? request.header?.csrfToken ?? "",
        ...(inboundCookie ? { Cookie: inboundCookie } : {}),
      },
      credentials: "include",
    });

    forwardUpstreamSetCookies(response);
    const formattedResponse = (await format(
      response
    )) as GetMyBlockPackByIdResponse;

    return formattedResponse;
  });

export const GetMyBlockPackById = (request: GetMyBlockPackByIdRequest) =>
  GetMyBlockPackByIdRpc({ data: request });

const GetMyBlockPacksByParentSubShelfIdRpc = createServerFn({
  method: "GET",
})
  .inputValidator((data: GetMyBlockPacksByParentSubShelfIdRequest) => data)
  .handler(
    async ({
      data: request,
    }): Promise<GetMyBlockPacksByParentSubShelfIdResponse> => {
      const { parentSubShelfId, areDeleted = false } = request.param;
      const params = new URLSearchParams({ areDeleted: String(areDeleted) });
      let url = `${import.meta.env.VITE_API_DOMAIN_URL}/${CurrentAPIBaseURL}/${APIURLPathDictionary.blockPack.getMyBlockPacksByParentSubShelfId(parentSubShelfId)}?${params}`;
      const inboundCookie = getRequestHeader("cookie");
      const userAgent =
        request.header?.userAgent ??
        getRequestHeader("User-Agent") ??
        "unknown";
      const response = await fetch(url, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": userAgent,
          "X-CSRF-Token":
            getRequestHeader("X-CSRF-Token") ?? request.header?.csrfToken ?? "",
          ...(inboundCookie ? { Cookie: inboundCookie } : {}),
        },
        credentials: "include",
      });

      forwardUpstreamSetCookies(response);
      const formattedResponse = (await format(
        response
      )) as GetMyBlockPacksByParentSubShelfIdResponse;

      return formattedResponse;
    }
  );

export const GetMyBlockPacksByParentSubShelfId = (
  request: GetMyBlockPacksByParentSubShelfIdRequest
) => GetMyBlockPacksByParentSubShelfIdRpc({ data: request });

const GetMyBlockPacksByRootShelfIdRpc = createServerFn({
  method: "GET",
})
  .inputValidator((data: GetMyBlockPacksByRootShelfIdRequest) => data)
  .handler(
    async ({
      data: request,
    }): Promise<GetMyBlockPacksByRootShelfIdResponse> => {
      const { rootShelfId, areDeleted = false } = request.param;
      const params = new URLSearchParams({ areDeleted: String(areDeleted) });
      let url = `${import.meta.env.VITE_API_DOMAIN_URL}/${CurrentAPIBaseURL}/${APIURLPathDictionary.blockPack.getMyBlockPacksByRootShelfId(rootShelfId)}?${params}`;
      const inboundCookie = getRequestHeader("cookie");
      const userAgent =
        request.header?.userAgent ??
        getRequestHeader("User-Agent") ??
        "unknown";
      const response = await fetch(url, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": userAgent,
          "X-CSRF-Token":
            getRequestHeader("X-CSRF-Token") ?? request.header?.csrfToken ?? "",
          ...(inboundCookie ? { Cookie: inboundCookie } : {}),
        },
        credentials: "include",
      });

      forwardUpstreamSetCookies(response);
      const formattedResponse = (await format(
        response
      )) as GetMyBlockPacksByRootShelfIdResponse;

      return formattedResponse;
    }
  );

export const GetMyBlockPacksByRootShelfId = (
  request: GetMyBlockPacksByRootShelfIdRequest
) => GetMyBlockPacksByRootShelfIdRpc({ data: request });

const CreateBlockPackRpc = createServerFn({ method: "POST" })
  .inputValidator((data: CreateBlockPackRequest) => data)
  .handler(async ({ data: request }): Promise<CreateBlockPackResponse> => {
    const inboundCookie = getRequestHeader("cookie");
    const userAgent =
      request.header?.userAgent ?? getRequestHeader("User-Agent") ?? "unknown";
    const response = await fetch(
      `${import.meta.env.VITE_API_DOMAIN_URL}/${CurrentAPIBaseURL}/${APIURLPathDictionary.blockPack.createBlockPack(request.body.parentSubShelfId)}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": userAgent,
          "X-CSRF-Token":
            getRequestHeader("X-CSRF-Token") ?? request.header?.csrfToken ?? "",
          ...(inboundCookie ? { Cookie: inboundCookie } : {}),
        },
        body: JSON.stringify(
          withoutPathParams(request.body, "parentSubShelfId")
        ),
        credentials: "include",
      }
    );

    forwardUpstreamSetCookies(response);
    const formattedResponse = (await format(
      response
    )) as CreateBlockPackResponse;

    return formattedResponse;
  });

export const CreateBlockPack = (request: CreateBlockPackRequest) =>
  CreateBlockPackRpc({ data: request });

const CreateBlockPacksRpc = createServerFn({ method: "POST" })
  .inputValidator((data: CreateBlockPacksRequest) => data)
  .handler(async ({ data: request }): Promise<CreateBlockPacksResponse> => {
    const inboundCookie = getRequestHeader("cookie");
    const userAgent =
      request.header?.userAgent ?? getRequestHeader("User-Agent") ?? "unknown";
    const response = await fetch(
      `${import.meta.env.VITE_API_DOMAIN_URL}/${CurrentAPIBaseURL}/${APIURLPathDictionary.blockPack.createBlockPacks}`,
      {
        method: "POST",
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
    const formattedResponse = (await format(
      response
    )) as CreateBlockPacksResponse;

    return formattedResponse;
  });

export const CreateBlockPacks = (request: CreateBlockPacksRequest) =>
  CreateBlockPacksRpc({ data: request });

const UpdateMyBlockPackByIdRpc = createServerFn({ method: "POST" })
  .inputValidator((data: UpdateMyBlockPackByIdRequest) => data)
  .handler(
    async ({ data: request }): Promise<UpdateMyBlockPackByIdResponse> => {
      const inboundCookie = getRequestHeader("cookie");
      const userAgent =
        request.header?.userAgent ??
        getRequestHeader("User-Agent") ??
        "unknown";
      const response = await fetch(
        `${import.meta.env.VITE_API_DOMAIN_URL}/${CurrentAPIBaseURL}/${APIURLPathDictionary.blockPack.updateMyBlockPackById(request.body.blockPackId)}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            "User-Agent": userAgent,
            "X-CSRF-Token":
              getRequestHeader("X-CSRF-Token") ??
              request.header?.csrfToken ??
              "",
            ...(inboundCookie ? { Cookie: inboundCookie } : {}),
          },
          body: JSON.stringify(withoutPathParams(request.body, "blockPackId")),
          credentials: "include",
        }
      );

      forwardUpstreamSetCookies(response);
      const formattedResponse = (await format(
        response
      )) as UpdateMyBlockPackByIdResponse;

      return formattedResponse;
    }
  );

export const UpdateMyBlockPackById = (request: UpdateMyBlockPackByIdRequest) =>
  UpdateMyBlockPackByIdRpc({ data: request });

const UpdateMyBlockPacksByIdsRpc = createServerFn({
  method: "POST",
})
  .inputValidator((data: UpdateMyBlockPacksByIdsRequest) => data)
  .handler(
    async ({ data: request }): Promise<UpdateMyBlockPacksByIdsResponse> => {
      const inboundCookie = getRequestHeader("cookie");
      const userAgent =
        request.header?.userAgent ??
        getRequestHeader("User-Agent") ??
        "unknown";
      const response = await fetch(
        `${import.meta.env.VITE_API_DOMAIN_URL}/${CurrentAPIBaseURL}/${APIURLPathDictionary.blockPack.updateMyBlockPacksByIds}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            "User-Agent": userAgent,
            "X-CSRF-Token":
              getRequestHeader("X-CSRF-Token") ??
              request.header?.csrfToken ??
              "",
            ...(inboundCookie ? { Cookie: inboundCookie } : {}),
          },
          body: JSON.stringify(request.body),
          credentials: "include",
        }
      );

      forwardUpstreamSetCookies(response);
      const formattedResponse = (await format(
        response
      )) as UpdateMyBlockPacksByIdsResponse;

      return formattedResponse;
    }
  );

export const UpdateMyBlockPacksByIds = (
  request: UpdateMyBlockPacksByIdsRequest
) => UpdateMyBlockPacksByIdsRpc({ data: request });

const MoveMyBlockPackByIdRpc = createServerFn({ method: "POST" })
  .inputValidator((data: MoveMyBlockPackByIdRequest) => data)
  .handler(async ({ data: request }): Promise<MoveMyBlockPackByIdResponse> => {
    const inboundCookie = getRequestHeader("cookie");
    const userAgent =
      request.header?.userAgent ?? getRequestHeader("User-Agent") ?? "unknown";
    const response = await fetch(
      `${import.meta.env.VITE_API_DOMAIN_URL}/${CurrentAPIBaseURL}/${APIURLPathDictionary.blockPack.moveMyBlockPackById(request.body.blockPackId)}`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": userAgent,
          "X-CSRF-Token":
            getRequestHeader("X-CSRF-Token") ?? request.header?.csrfToken ?? "",
          ...(inboundCookie ? { Cookie: inboundCookie } : {}),
        },
        body: JSON.stringify(withoutPathParams(request.body, "blockPackId")),
        credentials: "include",
      }
    );

    forwardUpstreamSetCookies(response);
    const formattedResponse = (await format(
      response
    )) as MoveMyBlockPackByIdResponse;

    return formattedResponse;
  });

export const MoveMyBlockPackById = (request: MoveMyBlockPackByIdRequest) =>
  MoveMyBlockPackByIdRpc({ data: request });

const MoveMyBlockPacksByParentSubShelfIdRpc = createServerFn({
  method: "POST",
})
  .inputValidator((data: MoveMyBlockPacksByParentSubShelfIdRequest) => data)
  .handler(
    async ({
      data: request,
    }): Promise<MoveMyBlockPacksByParentSubShelfIdResponse> => {
      const inboundCookie = getRequestHeader("cookie");
      const userAgent =
        request.header?.userAgent ??
        getRequestHeader("User-Agent") ??
        "unknown";
      const response = await fetch(
        `${import.meta.env.VITE_API_DOMAIN_URL}/${CurrentAPIBaseURL}/${APIURLPathDictionary.blockPack.moveMyBlockPacksByParentSubShelfId}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            "User-Agent": userAgent,
            "X-CSRF-Token":
              getRequestHeader("X-CSRF-Token") ??
              request.header?.csrfToken ??
              "",
            ...(inboundCookie ? { Cookie: inboundCookie } : {}),
          },
          body: JSON.stringify(request.body),
          credentials: "include",
        }
      );

      forwardUpstreamSetCookies(response);
      const formattedResponse = (await format(
        response
      )) as MoveMyBlockPacksByParentSubShelfIdResponse;

      return formattedResponse;
    }
  );

export const MoveMyBlockPacksByParentSubShelfId = (
  request: MoveMyBlockPacksByParentSubShelfIdRequest
) => MoveMyBlockPacksByParentSubShelfIdRpc({ data: request });

const MoveMyBlockPacksByParentSubShelfIdsRpc = createServerFn({
  method: "POST",
})
  .inputValidator((data: MoveMyBlockPacksByParentSubShelfIdsRequest) => data)
  .handler(
    async ({
      data: request,
    }): Promise<MoveMyBlockPacksByParentSubShelfIdsResponse> => {
      const inboundCookie = getRequestHeader("cookie");
      const userAgent =
        request.header?.userAgent ??
        getRequestHeader("User-Agent") ??
        "unknown";
      const response = await fetch(
        `${import.meta.env.VITE_API_DOMAIN_URL}/${CurrentAPIBaseURL}/${APIURLPathDictionary.blockPack.moveMyBlockPacksByParentSubShelfIds}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            "User-Agent": userAgent,
            "X-CSRF-Token":
              getRequestHeader("X-CSRF-Token") ??
              request.header?.csrfToken ??
              "",
            ...(inboundCookie ? { Cookie: inboundCookie } : {}),
          },
          body: JSON.stringify(request.body),
          credentials: "include",
        }
      );

      forwardUpstreamSetCookies(response);
      const formattedResponse = (await format(
        response
      )) as MoveMyBlockPacksByParentSubShelfIdsResponse;

      return formattedResponse;
    }
  );

export const MoveMyBlockPacksByParentSubShelfIds = (
  request: MoveMyBlockPacksByParentSubShelfIdsRequest
) => MoveMyBlockPacksByParentSubShelfIdsRpc({ data: request });

const RestoreMyBlockPackByIdRpc = createServerFn({ method: "POST" })
  .inputValidator((data: RestoreMyBlockPackByIdRequest) => data)
  .handler(
    async ({ data: request }): Promise<RestoreMyBlockPackByIdResponse> => {
      const inboundCookie = getRequestHeader("cookie");
      const userAgent =
        request.header?.userAgent ??
        getRequestHeader("User-Agent") ??
        "unknown";
      const response = await fetch(
        `${import.meta.env.VITE_API_DOMAIN_URL}/${CurrentAPIBaseURL}/${APIURLPathDictionary.blockPack.restoreMyBlockPackById(request.body.blockPackId)}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            "User-Agent": userAgent,
            "X-CSRF-Token":
              getRequestHeader("X-CSRF-Token") ??
              request.header?.csrfToken ??
              "",
            ...(inboundCookie ? { Cookie: inboundCookie } : {}),
          },
          body: JSON.stringify(withoutPathParams(request.body, "blockPackId")),
          credentials: "include",
        }
      );

      forwardUpstreamSetCookies(response);
      const formattedResponse = (await format(
        response
      )) as RestoreMyBlockPackByIdResponse;

      return formattedResponse;
    }
  );

export const RestoreMyBlockPackById = (
  request: RestoreMyBlockPackByIdRequest
) => RestoreMyBlockPackByIdRpc({ data: request });

const RestoreMyBlockPacksByIdsRpc = createServerFn({
  method: "POST",
})
  .inputValidator((data: RestoreMyBlockPacksByIdsRequest) => data)
  .handler(
    async ({ data: request }): Promise<RestoreMyBlockPacksByIdsResponse> => {
      const inboundCookie = getRequestHeader("cookie");
      const userAgent =
        request.header?.userAgent ??
        getRequestHeader("User-Agent") ??
        "unknown";
      const response = await fetch(
        `${import.meta.env.VITE_API_DOMAIN_URL}/${CurrentAPIBaseURL}/${APIURLPathDictionary.blockPack.restoreMyBlockPacksByIds}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            "User-Agent": userAgent,
            "X-CSRF-Token":
              getRequestHeader("X-CSRF-Token") ??
              request.header?.csrfToken ??
              "",
            ...(inboundCookie ? { Cookie: inboundCookie } : {}),
          },
          body: JSON.stringify(request.body),
          credentials: "include",
        }
      );

      forwardUpstreamSetCookies(response);
      const formattedResponse = (await format(
        response
      )) as RestoreMyBlockPacksByIdsResponse;

      return formattedResponse;
    }
  );

export const RestoreMyBlockPacksByIds = (
  request: RestoreMyBlockPacksByIdsRequest
) => RestoreMyBlockPacksByIdsRpc({ data: request });

const DeleteMyBlockPackByIdRpc = createServerFn({ method: "POST" })
  .inputValidator((data: DeleteMyBlockPackByIdRequest) => data)
  .handler(
    async ({ data: request }): Promise<DeleteMyBlockPackByIdResponse> => {
      const inboundCookie = getRequestHeader("cookie");
      const userAgent =
        request.header?.userAgent ??
        getRequestHeader("User-Agent") ??
        "unknown";
      const response = await fetch(
        `${import.meta.env.VITE_API_DOMAIN_URL}/${CurrentAPIBaseURL}/${APIURLPathDictionary.blockPack.deleteMyBlockPackById(request.body.blockPackId)}`,
        {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
            "User-Agent": userAgent,
            "X-CSRF-Token":
              getRequestHeader("X-CSRF-Token") ??
              request.header?.csrfToken ??
              "",
            ...(inboundCookie ? { Cookie: inboundCookie } : {}),
          },
          body: JSON.stringify(withoutPathParams(request.body, "blockPackId")),
          credentials: "include",
        }
      );

      forwardUpstreamSetCookies(response);
      const formattedResponse = (await format(
        response
      )) as DeleteMyBlockPackByIdResponse;

      return formattedResponse;
    }
  );

export const DeleteMyBlockPackById = (request: DeleteMyBlockPackByIdRequest) =>
  DeleteMyBlockPackByIdRpc({ data: request });

const DeleteMyBlockPacksByIdsRpc = createServerFn({
  method: "POST",
})
  .inputValidator((data: DeleteMyBlockPacksByIdsRequest) => data)
  .handler(
    async ({ data: request }): Promise<DeleteMyBlockPacksByIdsResponse> => {
      const inboundCookie = getRequestHeader("cookie");
      const userAgent =
        request.header?.userAgent ??
        getRequestHeader("User-Agent") ??
        "unknown";
      const response = await fetch(
        `${import.meta.env.VITE_API_DOMAIN_URL}/${CurrentAPIBaseURL}/${APIURLPathDictionary.blockPack.deleteMyBlockPacksByIds}`,
        {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
            "User-Agent": userAgent,
            "X-CSRF-Token":
              getRequestHeader("X-CSRF-Token") ??
              request.header?.csrfToken ??
              "",
            ...(inboundCookie ? { Cookie: inboundCookie } : {}),
          },
          body: JSON.stringify(request.body),
          credentials: "include",
        }
      );

      forwardUpstreamSetCookies(response);
      const formattedResponse = (await format(
        response
      )) as DeleteMyBlockPacksByIdsResponse;

      return formattedResponse;
    }
  );

export const DeleteMyBlockPacksByIds = (
  request: DeleteMyBlockPacksByIdsRequest
) => DeleteMyBlockPacksByIdsRpc({ data: request });

const HardDeleteMyBlockPacksByIdsRpc = createServerFn({ method: "POST" })
  .inputValidator((data: HardDeleteMyBlockPacksByIdsRequest) => data)
  .handler(
    async ({ data: request }): Promise<HardDeleteMyBlockPacksByIdsResponse> => {
      const inboundCookie = getRequestHeader("cookie");
      const userAgent =
        request.header?.userAgent ??
        getRequestHeader("User-Agent") ??
        "unknown";
      const response = await fetch(
        `${import.meta.env.VITE_API_DOMAIN_URL}/${CurrentAPIBaseURL}/${APIURLPathDictionary.blockPack.hardDeleteMyBlockPacksByIds}`,
        {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
            "User-Agent": userAgent,
            "X-CSRF-Token":
              getRequestHeader("X-CSRF-Token") ??
              request.header?.csrfToken ??
              "",
            ...(inboundCookie ? { Cookie: inboundCookie } : {}),
          },
          body: JSON.stringify(request.body),
          credentials: "include",
        }
      );

      forwardUpstreamSetCookies(response);
      const formattedResponse = (await format(
        response
      )) as HardDeleteMyBlockPacksByIdsResponse;

      return formattedResponse;
    }
  );

export const HardDeleteMyBlockPacksByIds = (
  request: HardDeleteMyBlockPacksByIdsRequest
) => HardDeleteMyBlockPacksByIdsRpc({ data: request });
