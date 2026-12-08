import { ApolloLink, HttpLink } from "@apollo/client";
import { SetContextLink } from "@apollo/client/link/context";
import { ErrorLink } from "@apollo/client/link/error";
import {
  ApolloClient,
  InMemoryCache,
} from "@apollo/client-integration-tanstack-start";
import { APIURLPathDictionary, CurrentAPIBaseURL } from "@packages/lib/url/api";
import { tap } from "rxjs";
import {
  getClientCSRFToken,
  setClientCSRFToken,
} from "@/api/functions/headers/csrfToken";
import { SearchQueryFieldsPolicy } from "@packages/api/hooks/graphql/policies/searchQueryFields.policy";

export const createApolloClient = () => {
  const apiDomainURL = APIURLPathDictionary.origin();
  const unavailable = APIURLPathDictionary.notFound();

  const httpLink = new HttpLink({
    uri:
      apiDomainURL === unavailable
        ? apiDomainURL
        : `${apiDomainURL}/${CurrentAPIBaseURL}/graphql/`,
    credentials: "include", // for including the cookies
  });

  const csrfLink = new SetContextLink(previousContext => {
    const csrfToken = getClientCSRFToken();
    const headers = new Headers(previousContext.headers);
    if (csrfToken) headers.set("X-CSRF-Token", csrfToken);
    else headers.delete("X-CSRF-Token");

    return {
      headers: Object.fromEntries(headers),
    };
  });

  const refreshLink = new ApolloLink((operation, forward) =>
    forward(operation).pipe(
      tap(result => {
        const csrfToken = (
          result as { refreshableTokens?: { newCSRFToken?: unknown } }
        ).refreshableTokens?.newCSRFToken;

        if (
          typeof window !== "undefined" &&
          operation.getContext().response?.ok &&
          typeof csrfToken === "string" &&
          csrfToken.trim() !== "" &&
          getClientCSRFToken() ===
            (operation.getContext().headers?.["x-csrf-token"] ?? null)
        ) {
          setClientCSRFToken(csrfToken);
        }
      })
    )
  );

  const errorLink = new ErrorLink(({ error, forward, operation }) => {
    if (error.name === "AbortError") {
      return undefined;
    }

    if (error) {
      console.error("[GraphQL error] GraphQL Errors:", error);
    }

    return undefined;
  });

  const cache = new InMemoryCache({
    typePolicies: {
      PrivateItem: { keyFields: ["id", "type"] },
      Query: {
        fields: {
          ...SearchQueryFieldsPolicy.fields,
          user: {
            keyArgs: ["id"],
          },
          shelf: {
            keyArgs: ["id"],
          },
        },
      },
      User: {
        fields: {
          shelves: {
            merge(existing = [], incoming) {
              return [...existing, ...incoming];
            },
          },
        },
      },
      Shelf: {
        fields: {
          materials: {
            merge(existing = [], incoming) {
              return [...existing, ...incoming];
            },
          },
        },
      },
    },
    possibleTypes: {
      // Union or Interface can be defined here
    },
  });

  return new ApolloClient({
    link: csrfLink.concat(errorLink).concat(refreshLink).concat(httpLink),
    cache: cache,
  });
};
