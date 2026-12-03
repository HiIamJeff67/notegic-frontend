import { ApolloClient, HttpLink, InMemoryCache } from "@apollo/client";
import { SetContextLink } from "@apollo/client/link/context";
import { searchQueryFieldPolicies } from "@packages/api/hooks/graphql/policies/searchQueryFields.policy";
import { APIURLPathDictionary, CurrentAPIBaseURL } from "@packages/lib/url/api";
import { request } from "@/api/functions/helpers/request";
import { getAccessToken } from "@/api/tokens/accessToken";

export const createApolloClient = () =>
  new ApolloClient({
    cache: new InMemoryCache({
      typePolicies: {
        PrivateItem: { keyFields: ["id", "type"] },
        Query: { fields: searchQueryFieldPolicies },
      },
    }),
    link: new SetContextLink(context => {
      const headers = new Headers(context.headers);
      const token = getAccessToken();

      if (token) headers.set("Authorization", `Bearer ${token}`);
      else headers.delete("Authorization");

      return { headers: Object.fromEntries(headers) };
    }).concat(
      new HttpLink({
        uri: `${APIURLPathDictionary.origin()}/${CurrentAPIBaseURL}/graphql/`,
        credentials: "omit",
        fetch: (url, options) => request(String(url), options),
      })
    ),
  });
