import {
  ApolloClient,
  ApolloLink,
  gql,
  InMemoryCache,
  Observable,
} from "@apollo/client";
import { SearchQueryFieldsPolicy } from "@api/hooks/graphql/policies/searchQueryFields.policy";

const query = gql`query Shelves($input: SearchRootShelfInput!) { searchRootShelves(input: $input) { totalCount searchEdges { node { id name } } } }`;
const variables = (deleted: boolean) => ({
  input: {
    query: "",
    isDeletedAt: deleted,
    first: 10,
    sortBy: "NAME",
    sortOrder: "ASC",
  },
});
const data = (name: string) => ({
  searchRootShelves: {
    __typename: "SearchRootShelfConnection",
    totalCount: 1,
    searchEdges: [
      {
        __typename: "SearchRootShelfEdge",
        node: { __typename: "PrivateRootShelf", id: "fixture", name },
      },
    ],
  },
});

test("a mutation refreshes watched searches and discards inactive filter variants", async () => {
  let requests = 0;
  const cache = new InMemoryCache({
    typePolicies: { Query: { fields: SearchQueryFieldsPolicy.fields } },
  });
  const client = new ApolloClient({
    cache,
    link: new ApolloLink(
      () =>
        new Observable(observer => {
          requests++;
          observer.next({ data: data("Confirmed") });
          observer.complete();
        })
    ),
  });
  cache.writeQuery({ query, variables: variables(false), data: data("Old") });
  cache.writeQuery({
    query,
    variables: variables(true),
    data: data("Deleted"),
  });
  let resolve!: (name: string) => void;
  const refreshed = new Promise<string>(done => {
    resolve = done;
  });
  const subscription = client
    .watchQuery<any>({
      query,
      variables: variables(false),
      fetchPolicy: "cache-first",
    })
    .subscribe(result => {
      const name = result.data?.searchRootShelves.searchEdges[0]?.node.name;
      if (name === "Confirmed") resolve(name);
    });
  SearchQueryFieldsPolicy.refresh(client, SearchQueryFieldsPolicy.shelfFields);
  await expect(refreshed).resolves.toBe("Confirmed");
  expect(requests).toBe(1);
  expect(cache.readQuery({ query, variables: variables(true) })).toBeNull();
  subscription.unsubscribe();
  client.stop();
});

test("queries that only read local cache do not cause remote requests", async () => {
  let requests = 0;
  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: new ApolloLink(
      () =>
        new Observable(() => {
          requests++;
        })
    ),
  });
  const subscription = client
    .watchQuery({
      query,
      variables: variables(true),
      fetchPolicy: "cache-only",
    })
    .subscribe(() => {});
  SearchQueryFieldsPolicy.refresh(client, SearchQueryFieldsPolicy.shelfFields);
  await Promise.resolve();
  expect(requests).toBe(0);
  subscription.unsubscribe();
  client.stop();
  expect(() =>
    SearchQueryFieldsPolicy.refresh(
      undefined,
      SearchQueryFieldsPolicy.shelfFields
    )
  ).not.toThrow();
});
