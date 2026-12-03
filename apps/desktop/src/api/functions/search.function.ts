import type { TypedDocumentNode } from "@graphql-typed-document-node/core";
import {
  SearchStationsDocument,
  SearchSubShelvesDocument,
  type SearchRootShelvesQueryVariables,
  type SearchStationsQueryVariables,
  type SearchSubShelvesQueryVariables,
} from "@packages/api/graphql/generated/graphql";
import { request as requestRemote } from "@/api/functions/helpers/request";
import {
  SearchRootShelfSortBy,
  SearchRootShelvesDocument,
  SearchSubShelfSortBy,
  SearchSortOrder,
} from "@packages/api/graphql/generated/graphql";
import { AccessControlPermission } from "@packages/api/interfaces/enums/accessControlPermission.enum";
import { MaxSearchLimit } from "@packages/lib/search/limits";
import { APIURLPathDictionary, CurrentAPIBaseURL } from "@packages/lib/url/api";
import { print } from "graphql";
import type { UUID } from "crypto";
import { getAccessToken } from "@/api/tokens/accessToken";

export type SearchedRootShelf = {
  id: string;
  name: string;
  permission: AccessControlPermission;
  subShelfCount: number;
  itemCount: number;
  updatedAt: Date;
  deletedAt: Date | null;
};

type SearchRootShelvesPayload = {
  data?: {
    searchRootShelves?: {
      searchEdges?: Array<{
        node?: {
          id: string;
          name: string;
          permission: AccessControlPermission;
          subShelfCount: number;
          itemCount: number;
          updatedAt: string;
          deletedAt?: string | null;
        };
      }>;
      searchPageInfo?: {
        hasNextPage: boolean;
        endEncodedSearchCursor?: string | null;
      };
    };
  };
};

export const SearchRootShelves = async (): Promise<SearchedRootShelf[]> => {
  const shelves: SearchedRootShelf[] = [];
  let after: string | undefined;

  do {
    const response = await requestRemote(
      `${APIURLPathDictionary.origin()}/${CurrentAPIBaseURL}/graphql/`,
      {
        method: "POST",
        headers: {
          ...(getAccessToken()
            ? { Authorization: `Bearer ${getAccessToken()}` }
            : {}),
          "Content-Type": "application/json",
        },
        credentials: "omit",
        body: JSON.stringify({
          query: print(SearchRootShelvesDocument),
          variables: {
            input: {
              query: "",
              first: MaxSearchLimit,
              sortBy: SearchRootShelfSortBy.Name,
              sortOrder: SearchSortOrder.Asc,
              ...(after ? { after } : {}),
            },
          },
        }),
      }
    );

    if (!response.ok) throw new Error("searchRootShelves failed");

    const payload = (await response.json()) as SearchRootShelvesPayload;
    const connection = payload.data?.searchRootShelves;

    if (!connection?.searchPageInfo) {
      throw new Error("Search response is missing root shelf page info");
    }

    shelves.push(
      ...(connection.searchEdges ?? []).flatMap(edge => {
        const node = edge.node;

        if (!node) return [];

        return [
          {
            id: node.id,
            name: node.name,
            permission: node.permission,
            subShelfCount: node.subShelfCount,
            itemCount: node.itemCount,
            updatedAt: new Date(node.updatedAt),
            deletedAt: node.deletedAt ? new Date(node.deletedAt) : null,
          },
        ];
      })
    );

    if (!connection.searchPageInfo.hasNextPage) break;

    after = connection.searchPageInfo.endEncodedSearchCursor ?? undefined;

    if (!after) {
      throw new Error("Search response is missing the root shelf cursor");
    }
  } while (after);

  return shelves;
};

export const SearchSubShelvesByRootShelfId = async (
  rootShelfId: string,
  areDeleted = false
) => {
  type SearchSubShelf = {
    id: string;
    name: string;
    rootShelfId: string;
    prevSubShelfId?: string | null;
    path: string[];
    deletedAt?: string | null;
    updatedAt: string;
    createdAt: string;
  };

  const shelves: SearchSubShelf[] = [];
  let after: string | undefined;

  do {
    const response = await SearchSubShelvesPage({
      variables: {
        input: {
          query: "",
          rootShelfId: rootShelfId as UUID,
          isDeletedAt: areDeleted,
          first: MaxSearchLimit,
          sortBy: SearchSubShelfSortBy.PathLength,
          sortOrder: SearchSortOrder.Asc,
          ...(after ? { after } : {}),
        },
      },
    });
    const connection = response.data.searchSubShelves;

    shelves.push(
      ...connection.searchEdges.map(
        edge => edge.node as unknown as SearchSubShelf
      )
    );

    if (!connection.searchPageInfo.hasNextPage) break;

    after = connection.searchPageInfo.endEncodedSearchCursor ?? undefined;

    if (!after) {
      throw new Error("Search response is missing the sub shelf cursor");
    }
  } while (after);

  return shelves.map(shelf => ({
    ...shelf,
    prevSubShelfId: shelf.prevSubShelfId ?? null,
    deletedAt: shelf.deletedAt ? new Date(shelf.deletedAt) : null,
    updatedAt: new Date(shelf.updatedAt),
    createdAt: new Date(shelf.createdAt),
  }));
};

export const SearchRootShelvesPage = (options: {
  variables: SearchRootShelvesQueryVariables;
}) => query(SearchRootShelvesDocument, options.variables);

export const SearchStationsPage = (options: {
  variables: SearchStationsQueryVariables;
}) => query(SearchStationsDocument, options.variables);

export const SearchSubShelvesPage = (options: {
  variables: SearchSubShelvesQueryVariables;
}) => query(SearchSubShelvesDocument, options.variables);

const query = async <T, V>(
  document: TypedDocumentNode<T, V>,
  variables: V
): Promise<{ data: T }> => {
  const response = await requestRemote(
    `${APIURLPathDictionary.origin()}/${CurrentAPIBaseURL}/graphql/`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${getAccessToken() ?? ""}`,
        "Content-Type": "application/json",
      },
      credentials: "omit",
      body: JSON.stringify({ query: print(document), variables }),
    }
  );
  const result = (await response.json()) as { data?: T };

  if (!result.data) throw new Error("Search response is missing data");

  return { data: result.data };
};
