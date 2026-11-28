import type { TypedDocumentNode } from "@graphql-typed-document-node/core";
import {
  SearchStationsDocument,
  SearchSubShelvesDocument,
  type SearchRootShelvesQueryVariables,
  type SearchStationsQueryVariables,
  type SearchSubShelvesQueryVariables,
} from "@packages/api/graphql/generated/graphql";
import { request as requestRemote } from "./helpers/request";
import {
  SearchRootShelfSortBy,
  SearchRootShelvesDocument,
  SearchSortOrder,
} from "@packages/api/graphql/generated/graphql";
import { AccessControlPermission } from "@packages/api/interfaces/enums/accessControlPermission.enum";
import { MaxSearchLimit } from "@packages/lib/search/limits";
import { APIURLPathDictionary, CurrentAPIBaseURL } from "@packages/lib/url/api";
import { print } from "graphql";
import { getAccessToken } from "../tokens/accessToken";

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
    };
  };
};

export const SearchRootShelves = async (): Promise<SearchedRootShelf[]> => {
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
          },
        },
      }),
    }
  );

  if (!response.ok) throw new Error("searchRootShelves failed");

  const payload = (await response.json()) as SearchRootShelvesPayload;

  return (payload.data?.searchRootShelves?.searchEdges ?? []).flatMap(edge => {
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
  });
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
